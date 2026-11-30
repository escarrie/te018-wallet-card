// Passerelle NFC Windows (plan 19) : équivalent de main.swift. Un seul exécutable, qui s'installe lui-même
// pour l'utilisateur courant (sans droits administrateur) : %LOCALAPPDATA%\TE018\passerelle-nfc.exe.
#include <windows.h>
#include <shellapi.h>
#include <stdio.h>
#include <wchar.h>
#include <winscard.h>

#define NAME L"Passerelle NFC TE018"
#define RUN_KEY L"Software\\Microsoft\\Windows\\CurrentVersion\\Run"
#define WM_TRAY (WM_APP + 1)
enum { ID_AUTO = 1, ID_UNINSTALL, ID_QUIT };

static SCARDCONTEXT ctx;
static BOOL opened;
static wchar_t handled[256], status[160] = L"Lecteur : recherche…";
static int failures;
static NOTIFYICONDATAW tray;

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
    if (!read || !targetIsCaisse()) continue;
    for (char *c = hex; *c; c++) press(0, (wchar_t)*c);
    press(VK_RETURN, 0);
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
    AppendMenuW(menu, autostart() ? MF_CHECKED : 0, ID_AUTO, L"Lancer au démarrage");
    AppendMenuW(menu, 0, ID_UNINSTALL, L"Désinstaller");
    AppendMenuW(menu, 0, ID_QUIT, L"Quitter");
    POINT p;
    GetCursorPos(&p);
    SetForegroundWindow(h);
    int id = TrackPopupMenu(menu, TPM_RETURNCMD, p.x, p.y, 0, h, NULL);
    DestroyMenu(menu);
    if (id == ID_AUTO) setAutostart(!autostart(), self);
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
  ShellExecuteW(NULL, L"open", dst, NULL, NULL, SW_SHOWNORMAL);
  MessageBoxW(NULL, L"Passerelle installée : son icône est près de l'horloge.", NAME, MB_ICONINFORMATION);
  return TRUE;
}

int WINAPI wWinMain(HINSTANCE inst, HINSTANCE prev, PWSTR cmd, int show) {
  (void)prev; (void)cmd; (void)show;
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
