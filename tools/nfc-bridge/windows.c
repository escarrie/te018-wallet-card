// Passerelle NFC Windows (plan 19) : équivalent de main.swift. Un seul exécutable, qui s'installe lui-même
// pour l'utilisateur courant (sans droits administrateur) : %LOCALAPPDATA%\TE018\passerelle-nfc.exe.
// Appairée (plan 20) : inscrit aussi sur la carte le lien de consultation du solde (NDEF NTAG213) ; le serveur
// décide du contenu et ne marque la carte programmée qu'après relecture conforme.
#include <windows.h>
#include <shellapi.h>
#include <stdio.h>
#include <wchar.h>
#include <winhttp.h>
#include <winscard.h>

#define NAME L"Passerelle NFC TE018"
#define RUN_KEY L"Software\\Microsoft\\Windows\\CurrentVersion\\Run"
#define CFG_KEY L"Software\\TE018\\PasserelleNFC"
#define SCHEME_KEY L"Software\\Classes\\scoutwallet-bridge"
#define WM_TRAY (WM_APP + 1)
enum { ID_AUTO = 1, ID_UNINSTALL, ID_QUIT, ID_PASTE, ID_FORGET };

static SCARDCONTEXT ctx;
static BOOL opened;
static wchar_t handled[256], status[160] = L"Lecteur : recherche…";
static int failures;
static NOTIFYICONDATAW tray;
static wchar_t lastLink[160] = L"Lien : aucune carte programmée";

static BOOL ensure(void) {
  if (opened && SCardIsValidContext(ctx) == SCARD_S_SUCCESS) return TRUE;
  if (opened) SCardReleaseContext(ctx);
  opened = SCardEstablishContext(SCARD_SCOPE_USER, NULL, NULL, &ctx) == SCARD_S_SUCCESS;
  return opened;
}

static BOOL readUid(const wchar_t *reader, char *hex) {
  SCARDHANDLE card;
  DWORD proto = 0;
  if (SCardConnectW(ctx, reader, SCARD_SHARE_SHARED, SCARD_PROTOCOL_T0 | SCARD_PROTOCOL_T1, &card, &proto))
    return FALSE;
  const BYTE apdu[] = {0xFF, 0xCA, 0, 0, 0}; // « Get UID » : lecture seule
  BYTE res[64];
  DWORD len = sizeof res;
  LONG rc = SCardTransmit(card, proto == SCARD_PROTOCOL_T0 ? SCARD_PCI_T0 : SCARD_PCI_T1, apdu, sizeof apdu, NULL, res, &len);
  SCardDisconnect(card, SCARD_LEAVE_CARD);
  if (rc || len < 3 || res[len - 2] != 0x90 || res[len - 1]) return FALSE;
  len -= 2;
  if ((len != 4 && len != 7 && len != 10) || (len == 4 && res[0] == 0x08)) return FALSE; // 08 : identifiant aléatoire
  for (DWORD i = 0; i < len; i++) sprintf(hex + 2 * i, "%02x", res[i]);
  return TRUE;
}

// Seulement une fenêtre « Caisse TE018 » d'un navigateur connu.
static BOOL targetIsCaisse(void) {
  HWND w = GetForegroundWindow();
  wchar_t title[512] = L"", path[MAX_PATH] = L"";
  DWORD pid = 0, size = MAX_PATH;
  GetWindowTextW(w, title, 512);
  if (!wcsstr(title, L"Caisse TE018")) return FALSE;
  GetWindowThreadProcessId(w, &pid);
  HANDLE p = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid);
  if (!p) return FALSE;
  QueryFullProcessImageNameW(p, 0, path, &size);
  CloseHandle(p);
  const wchar_t *exe = wcsrchr(path, L'\\');
  const wchar_t *ok[] = {L"chrome.exe", L"msedge.exe", L"firefox.exe", L"brave.exe", L"opera.exe"};
  for (int i = 0; exe && i < 5; i++)
    if (!_wcsicmp(exe + 1, ok[i])) return TRUE;
  return FALSE;
}

static void press(WORD vk, wchar_t c) {
  INPUT in[2] = {0};
  for (int i = 0; i < 2; i++) {
    in[i].type = INPUT_KEYBOARD;
    in[i].ki.wVk = vk;
    in[i].ki.wScan = c;
    in[i].ki.dwFlags = (c ? KEYEVENTF_UNICODE : 0) | (i ? KEYEVENTF_KEYUP : 0);
  }
  SendInput(2, in, sizeof(INPUT));
  Sleep(5);
}

// ─── Lien public de la carte (plan 20) ─────────────────────────────────────

static BOOL cfgGet(const wchar_t *name, wchar_t *out, DWORD chars) {
  DWORD size = chars * sizeof(wchar_t);
  out[0] = 0;
  return RegGetValueW(HKEY_CURRENT_USER, CFG_KEY, name, RRF_RT_REG_SZ, NULL, out, &size) == 0 && out[0];
}
static void cfgSet(const wchar_t *name, const wchar_t *value) {
  if (value) RegSetKeyValueW(HKEY_CURRENT_USER, CFG_KEY, name, REG_SZ, value, (DWORD)((wcslen(value) + 1) * sizeof(wchar_t)));
  else RegDeleteKeyValueW(HKEY_CURRENT_USER, CFG_KEY, name);
}
static int hexval(wchar_t c) {
  return c >= L'0' && c <= L'9' ? c - L'0' : c >= L'a' && c <= L'f' ? c - L'a' + 10 : c >= L'A' && c <= L'F' ? c - L'A' + 10 : -1;
}
// Valeur d'un paramètre de requête, décodée (%XX).
static BOOL queryParam(const wchar_t *link, const wchar_t *key, wchar_t *out, int max) {
  const wchar_t *q = wcschr(link, L'?');
  size_t k = wcslen(key);
  for (const wchar_t *p = q; p && *p; p = wcschr(p + 1, L'&')) {
    if (wcsncmp(p + 1, key, k) || p[1 + k] != L'=') continue;
    int n = 0;
    for (const wchar_t *c = p + 2 + k; *c && *c != L'&' && n < max - 1; c++) {
      if (*c == L'%' && hexval(c[1]) >= 0 && hexval(c[2]) >= 0) { out[n++] = (wchar_t)(hexval(c[1]) * 16 + hexval(c[2])); c += 2; }
      else out[n++] = *c == L'+' ? L' ' : *c;
    }
    out[n] = 0;
    return n > 0;
  }
  return FALSE;
}
// `scoutwallet-bridge://pair?url=…&token=…` → configuration enregistrée.
static BOOL pair(const wchar_t *link) {
  wchar_t url[512], token[256];
  if (wcsncmp(link, L"scoutwallet-bridge://pair", 25) || !queryParam(link, L"url", url, 512) ||
      !queryParam(link, L"token", token, 256) || wcsncmp(url, L"http", 4) || wcslen(token) < 20)
    return FALSE;
  cfgSet(L"Server", url);
  cfgSet(L"Token", token);
  return TRUE;
}
static void pairFeedback(BOOL ok) {
  MessageBoxW(NULL, ok ? L"Passerelle appairée : les cartes posées sur le lecteur recevront le lien de consultation du solde."
                       : L"Lien d'appairage invalide : copiez celui de Paramètres › Lecteur de cartes USB.",
              NAME, ok ? MB_ICONINFORMATION : MB_ICONWARNING);
}

static BOOL apdu(const wchar_t *reader, const BYTE *in, DWORD inLen, BYTE *out, DWORD *outLen) {
  SCARDHANDLE card;
  DWORD proto = 0, len = 300;
  BYTE res[300];
  if (SCardConnectW(ctx, reader, SCARD_SHARE_SHARED, SCARD_PROTOCOL_T0 | SCARD_PROTOCOL_T1, &card, &proto)) return FALSE;
  LONG rc = SCardTransmit(card, proto == SCARD_PROTOCOL_T0 ? SCARD_PCI_T0 : SCARD_PCI_T1, in, inLen, NULL, res, &len);
  SCardDisconnect(card, SCARD_LEAVE_CARD);
  if (rc || len < 2 || res[len - 2] != 0x90 || res[len - 1] || len - 2 > *outLen) return FALSE;
  memcpy(out, res, len - 2);
  *outLen = len - 2;
  return TRUE;
}
// Zone utilisateur NTAG213 : pages 4 à 39 (144 octets), lues par 4 pages.
static BOOL readUserMemory(const wchar_t *reader, BYTE *mem) {
  for (int page = 4; page < 40; page += 4) {
    BYTE cmd[] = {0xFF, 0xB0, 0x00, (BYTE)page, 0x10};
    DWORD len = 16;
    if (!apdu(reader, cmd, sizeof cmd, mem + (page - 4) * 4, &len) || len != 16) return FALSE;
  }
  return TRUE;
}
static BOOL writePage(const wchar_t *reader, int page, const BYTE *data) {
  BYTE cmd[9] = {0xFF, 0xD6, 0x00, (BYTE)page, 0x04};
  memcpy(cmd + 5, data, 4);
  BYTE out[4];
  DWORD len = sizeof out;
  return apdu(reader, cmd, sizeof cmd, out, &len);
}
static int unhex(const char *h, BYTE *out, int max) {
  int n = 0;
  while (h[0] && h[1] && h[0] != ' ' && n < max) {
    int a = hexval((wchar_t)h[0]), b = hexval((wchar_t)h[1]);
    if (a < 0 || b < 0) return -1;
    out[n++] = (BYTE)(a * 16 + b);
    h += 2;
  }
  return n;
}

// POST /api/bridge/card-link → code HTTP (0 si injoignable), corps dans `body`.
static DWORD askServer(const char *uid, const BYTE *mem, char *body, DWORD max) {
  wchar_t server[512], token[256], host[256], path[1024], headers[400];
  if (!cfgGet(L"Server", server, 512) || !cfgGet(L"Token", token, 256)) return 0;
  URL_COMPONENTS u = {0};
  u.dwStructSize = sizeof u;
  u.lpszHostName = host; u.dwHostNameLength = 256;
  u.lpszUrlPath = path; u.dwUrlPathLength = 900;
  if (!WinHttpCrackUrl(server, 0, 0, &u)) return 0;
  wcscat(path, L"/api/bridge/card-link");
  char form[400];
  int n = snprintf(form, sizeof form, "uid=%s&ndef=", uid);
  for (int i = 0; i < 144; i++) n += snprintf(form + n, sizeof form - n, "%02x", mem[i]);
  _snwprintf(headers, 400, L"Authorization: Bearer %ls\r\nContent-Type: application/x-www-form-urlencoded", token);
  DWORD status = 0, size = sizeof status, got = 0, total = 0;
  HINTERNET s = WinHttpOpen(NAME, WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, NULL, NULL, 0), c = NULL, r = NULL;
  if (s) WinHttpSetTimeouts(s, 4000, 4000, 4000, 4000);
  if (s) c = WinHttpConnect(s, host, u.nPort, 0);
  if (c) r = WinHttpOpenRequest(c, L"POST", path, NULL, NULL, NULL, u.nScheme == INTERNET_SCHEME_HTTPS ? WINHTTP_FLAG_SECURE : 0);
  if (r && WinHttpSendRequest(r, headers, (DWORD)-1, form, (DWORD)n, (DWORD)n, 0) && WinHttpReceiveResponse(r, NULL)) {
    WinHttpQueryHeaders(r, WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER, NULL, &status, &size, NULL);
    while (total < max - 1 && WinHttpReadData(r, body + total, max - 1 - total, &got) && got) total += got;
  }
  body[total] = 0;
  while (total && (body[total - 1] == '\n' || body[total - 1] == '\r')) body[--total] = 0;
  if (r) WinHttpCloseHandle(r);
  if (c) WinHttpCloseHandle(c);
  if (s) WinHttpCloseHandle(s);
  return status;
}

// Lit la zone NDEF, demande le contenu attendu, écrit si besoin, relit et confirme (2 passages au plus).
static void programLink(const wchar_t *reader, const char *uid) {
  wchar_t server[8];
  if (!cfgGet(L"Server", server, 8)) return;
  for (int attempt = 0; attempt < 2; attempt++) {
    BYTE mem[144], cc[4], data[144];
    char body[400];
    if (!readUserMemory(reader, mem)) { wcscpy(lastLink, L"Lien : lecture de la carte impossible"); return; }
    DWORD status = askServer(uid, mem, body, sizeof body);
    if (!status) { wcscpy(lastLink, L"Lien : serveur injoignable"); return; }
    if (status == 401) { wcscpy(lastLink, L"Lien : appairage refusé, appairez de nouveau"); return; }
    if (status == 404) return; // carte inconnue ou en stock
    if (!strcmp(body, "ok")) { if (attempt) wcscpy(lastLink, L"Lien : dernière carte programmée et vérifiée"); return; }
    int dataLen;
    if (attempt || strncmp(body, "write ", 6) || unhex(body + 6, cc, 4) != 4 || body[14] != ' ' ||
        (dataLen = unhex(body + 15, data, 144)) <= 0 || dataLen % 4) {
      wcscpy(lastLink, L"Lien : relecture non conforme, nouvel essai au prochain passage");
      return;
    }
    // Capability Container (page 3, programmation unique) : écrit seulement si vierge.
    BYTE p3cmd[] = {0xFF, 0xB0, 0x00, 0x03, 0x04}, p3[16];
    DWORD p3len = sizeof p3;
    if (apdu(reader, p3cmd, sizeof p3cmd, p3, &p3len) && p3len >= 4 && !(p3[0] | p3[1] | p3[2] | p3[3])) writePage(reader, 3, cc);
    for (int i = 0; i < dataLen; i += 4)
      if (!writePage(reader, 4 + i / 4, data + i)) { wcscpy(lastLink, L"Lien : carte retirée trop tôt, reposez-la"); return; }
  }
}

static void registerScheme(const wchar_t *exe) {
  wchar_t cmd[MAX_PATH + 16];
  _snwprintf(cmd, MAX_PATH + 16, L"\"%ls\" \"%%1\"", exe);
  RegSetKeyValueW(HKEY_CURRENT_USER, SCHEME_KEY, NULL, REG_SZ, L"URL:Passerelle NFC TE018", 50);
  RegSetKeyValueW(HKEY_CURRENT_USER, SCHEME_KEY, L"URL Protocol", REG_SZ, L"", 2);
  RegSetKeyValueW(HKEY_CURRENT_USER, SCHEME_KEY L"\\shell\\open\\command", NULL, REG_SZ, cmd, (DWORD)((wcslen(cmd) + 1) * sizeof(wchar_t)));
}

static void pasteFromClipboard(HWND h) {
  BOOL ok = FALSE;
  if (OpenClipboard(h)) {
    HANDLE data = GetClipboardData(CF_UNICODETEXT);
    const wchar_t *text = data ? (const wchar_t *)GlobalLock(data) : NULL;
    if (text) {
      wchar_t link[1024];
      wcsncpy(link, text, 1023);
      link[1023] = 0;
      GlobalUnlock(data);
      for (wchar_t *e = link + wcslen(link); e > link && (e[-1] == L' ' || e[-1] == L'\n' || e[-1] == L'\r'); ) *--e = 0;
      ok = pair(link);
    }
    CloseClipboard();
  }
  pairFeedback(ok);
}

static void poll(void) {
  wchar_t readers[2048] = L"";
  DWORD len = 2048;
  if (!ensure() || SCardListReadersW(ctx, NULL, readers, &len) || !readers[0]) {
    // Le service carte à puce s'arrête quand aucun lecteur n'est branché : on rouvre au prochain passage.
    if (opened) SCardReleaseContext(ctx);
    opened = FALSE;
    handled[0] = 0;
    wcscpy(status, L"Lecteur : aucun");
    return;
  }
  _snwprintf(status, 159, L"Lecteur : %ls", readers);
  BOOL any = FALSE;
  for (wchar_t *r = readers; *r; r += wcslen(r) + 1) {
    SCARD_READERSTATEW st = {0};
    st.szReader = r;
    if (SCardGetStatusChangeW(ctx, 0, &st, 1) || !(st.dwEventState & SCARD_STATE_PRESENT)) {
      if (!wcscmp(handled, r)) handled[0] = 0;
      continue;
    }
    any = TRUE;
    if (!wcscmp(handled, r)) continue;
    char hex[32] = "";
    BOOL read = readUid(r, hex);
    if (!read && ++failures < 8) continue;
    failures = 0;
    wcsncpy(handled, r, 255); // une seule fois tant que la carte n'est pas retirée
    if (!read) continue;
    if (targetIsCaisse()) {
      for (char *c = hex; *c; c++) press(0, (wchar_t)*c);
      press(VK_RETURN, 0);
    }
    programLink(r, hex);
  }
  if (!any) failures = 0;
}

static BOOL autostart(void) { return RegGetValueW(HKEY_CURRENT_USER, RUN_KEY, NAME, RRF_RT_REG_SZ, NULL, NULL, NULL) == 0; }
static void setAutostart(BOOL on, const wchar_t *exe) {
  wchar_t v[MAX_PATH + 2];
  _snwprintf(v, MAX_PATH + 2, L"\"%ls\"", exe);
  if (on) RegSetKeyValueW(HKEY_CURRENT_USER, RUN_KEY, NAME, REG_SZ, v, (DWORD)((wcslen(v) + 1) * sizeof(wchar_t)));
  else RegDeleteKeyValueW(HKEY_CURRENT_USER, RUN_KEY, NAME);
}

static LRESULT CALLBACK proc(HWND h, UINT m, WPARAM w, LPARAM l) {
  wchar_t self[MAX_PATH];
  GetModuleFileNameW(NULL, self, MAX_PATH);
  if (m == WM_TIMER) poll();
  else if (m == WM_TRAY && (l == WM_RBUTTONUP || l == WM_LBUTTONUP)) {
    HMENU menu = CreatePopupMenu();
    AppendMenuW(menu, MF_GRAYED, 0, status);
    wchar_t server[512], paired[600];
    if (cfgGet(L"Server", server, 512)) {
      _snwprintf(paired, 600, L"Appairée : %ls", server);
      AppendMenuW(menu, MF_GRAYED, 0, paired);
      AppendMenuW(menu, MF_GRAYED, 0, lastLink);
      AppendMenuW(menu, 0, ID_FORGET, L"Oublier l'appairage");
    } else AppendMenuW(menu, MF_GRAYED, 0, L"Non appairée (le lien des cartes n'est pas programmé)");
    AppendMenuW(menu, 0, ID_PASTE, L"Coller le lien d'appairage");
    AppendMenuW(menu, autostart() ? MF_CHECKED : 0, ID_AUTO, L"Lancer au démarrage");
    AppendMenuW(menu, 0, ID_UNINSTALL, L"Désinstaller");
    AppendMenuW(menu, 0, ID_QUIT, L"Quitter");
    POINT p;
    GetCursorPos(&p);
    SetForegroundWindow(h);
    int id = TrackPopupMenu(menu, TPM_RETURNCMD, p.x, p.y, 0, h, NULL);
    DestroyMenu(menu);
    if (id == ID_AUTO) setAutostart(!autostart(), self);
    if (id == ID_PASTE) pasteFromClipboard(h);
    if (id == ID_FORGET) { cfgSet(L"Server", NULL); cfgSet(L"Token", NULL); }
    if (id == ID_UNINSTALL && MessageBoxW(h, L"Désinstaller la passerelle NFC ?", NAME, MB_YESNO | MB_ICONQUESTION) == IDYES) {
      setAutostart(FALSE, self);
      // Un exécutable ne peut pas se supprimer : suppression au prochain redémarrage si besoin.
      wchar_t old[MAX_PATH + 8];
      _snwprintf(old, MAX_PATH + 8, L"%ls.old", self);
      DeleteFileW(old);
      MoveFileW(self, old);
      DestroyWindow(h);
    }
    if (id == ID_QUIT) DestroyWindow(h);
  } else if (m == WM_DESTROY) {
    Shell_NotifyIconW(NIM_DELETE, &tray);
    PostQuitMessage(0);
  } else return DefWindowProcW(h, m, w, l);
  return 0;
}

// Premier lancement (depuis Téléchargements) : copie dans le profil, puis lance la copie.
static BOOL installIfNeeded(void) {
  wchar_t self[MAX_PATH], dir[MAX_PATH], dst[MAX_PATH + 32];
  GetModuleFileNameW(NULL, self, MAX_PATH);
  DWORD n = GetEnvironmentVariableW(L"LOCALAPPDATA", dir, MAX_PATH - 8);
  if (!n || n >= MAX_PATH - 8) return FALSE;
  wcscat(dir, L"\\TE018");
  _snwprintf(dst, MAX_PATH + 32, L"%ls\\passerelle-nfc.exe", dir);
  if (!_wcsicmp(self, dst)) return FALSE;
  int a = MessageBoxW(NULL,
    L"Installer la passerelle NFC ?\n\nElle lit l'identifiant des cartes sur un lecteur ACR122U et le saisit dans la "
    L"fenêtre « Caisse TE018 » du navigateur.\n\nOui : installer et lancer à chaque démarrage\n"
    L"Non : installer sans lancement automatique", NAME, MB_YESNOCANCEL | MB_ICONQUESTION);
  if (a == IDCANCEL) return TRUE;
  HWND running = FindWindowW(L"TE018NfcBridge", NULL);
  if (running) { PostMessageW(running, WM_CLOSE, 0, 0); Sleep(1500); }
  CreateDirectoryW(dir, NULL);
  if (!CopyFileW(self, dst, FALSE)) {
    MessageBoxW(NULL, L"L'installation a échoué : fermez la passerelle puis réessayez.", NAME, MB_ICONERROR);
    return TRUE;
  }
  setAutostart(a == IDYES, dst);
  registerScheme(dst);
  ShellExecuteW(NULL, L"open", dst, NULL, NULL, SW_SHOWNORMAL);
  MessageBoxW(NULL, L"Passerelle installée : son icône est près de l'horloge.", NAME, MB_ICONINFORMATION);
  return TRUE;
}

int WINAPI wWinMain(HINSTANCE inst, HINSTANCE prev, PWSTR cmd, int show) {
  (void)prev; (void)show;
  // Lien d'appairage ouvert depuis Paramètres (`scoutwallet-bridge://pair?…`, schéma enregistré à l'installation).
  int argc = 0;
  wchar_t **argv = CommandLineToArgvW(cmd && cmd[0] ? cmd : L"x", &argc);
  if (cmd && cmd[0] && argv && argc >= 1 && !wcsncmp(argv[0], L"scoutwallet-bridge:", 19)) {
    pairFeedback(pair(argv[0]));
    LocalFree(argv);
    return 0;
  }
  if (argv) LocalFree(argv);
  if (installIfNeeded()) return 0;
  CreateMutexW(NULL, TRUE, L"TE018NfcBridgeMutex");
  if (GetLastError() == ERROR_ALREADY_EXISTS) return 0;
  WNDCLASSW wc = {0};
  wc.lpfnWndProc = proc;
  wc.hInstance = inst;
  wc.lpszClassName = L"TE018NfcBridge";
  RegisterClassW(&wc);
  HWND h = CreateWindowW(wc.lpszClassName, NAME, 0, 0, 0, 0, 0, NULL, NULL, inst, NULL);
  tray.cbSize = sizeof tray;
  tray.hWnd = h;
  tray.uID = 1;
  tray.uFlags = NIF_ICON | NIF_MESSAGE | NIF_TIP;
  tray.uCallbackMessage = WM_TRAY;
  tray.hIcon = LoadIcon(NULL, IDI_APPLICATION);
  wcscpy(tray.szTip, NAME);
  Shell_NotifyIconW(NIM_ADD, &tray);
  SetTimer(h, 1, 150, NULL);
  MSG msg;
  while (GetMessageW(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageW(&msg); }
  return 0;
}
