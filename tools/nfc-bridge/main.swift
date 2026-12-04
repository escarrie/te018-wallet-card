// Passerelle NFC macOS (plan 19) : lit l'UID d'une carte sur un lecteur PC/SC (ACR122U) et le « tape »
// suivi d'Entrée dans le navigateur au premier plan, comme un lecteur USB en mode clavier.
// - Appairée (plan 20) : inscrit aussi sur la carte le lien de consultation du solde (NDEF, NTAG213), après avoir
//   tapé l'UID. Le serveur décide du contenu ; la carte n'est marquée programmée qu'après relecture conforme.
//   Non appairée : lecture seule (« Get UID »), rien n'est écrit.
// - Caractères envoyés en Unicode : indépendant de la disposition du clavier (AZERTY belge…).
// - Ne tape que dans une fenêtre de navigateur « Caisse TE018 », jamais quand un champ de mot de passe est actif.
// Options : --dry-run (affiche sans taper), --check (vérifie lecteur et autorisation, puis quitte).
import AppKit
import ApplicationServices
import Carbon
import ServiceManagement

let browsers: Set<String> = [
    "com.apple.Safari", "com.apple.SafariTechnologyPreview", "com.google.Chrome", "org.chromium.Chromium",
    "com.microsoft.edgemac", "com.brave.Browser", "company.thebrowser.Browser", "org.mozilla.firefox",
]
let dryRun = CommandLine.arguments.contains("--dry-run")
let checkOnly = CommandLine.arguments.contains("--check")

setvbuf(stdout, nil, _IOLBF, 0)
func log(_ s: String) {
    let f = DateFormatter()
    f.dateFormat = "HH:mm:ss"
    print("[\(f.string(from: Date()))] \(s)")
}

/// Lecteurs branchés ; nil si le service carte à puce est inaccessible.
func listReaders() -> [String]? {
    var buf = [CChar](repeating: 0, count: 2048)
    guard nfc_readers(&buf, UInt32(buf.count)) == 0 else { return nil }
    return String(cString: buf).split(separator: "\n").map(String.init)
}

/// UID en hex minuscules.
func readUid(_ reader: String) -> String? {
    var out = [UInt8](repeating: 0, count: 16)
    let n = Int(nfc_uid(reader, &out, UInt32(out.count)))
    // 4 octets commençant par 08 : identifiant aléatoire (téléphone, carte bancaire), inutilisable.
    guard [4, 7, 10].contains(n), !(n == 4 && out[0] == 0x08) else { return nil }
    return out.prefix(n).map { String(format: "%02x", $0) }.joined()
}

/// Titre de la fenêtre active (le titre de toutes les pages contient « Caisse TE018 »).
func focusedTitle(_ pid: pid_t) -> String {
    let app = AXUIElementCreateApplication(pid)
    AXUIElementSetMessagingTimeout(app, 0.5)
    var win: CFTypeRef?
    var title: CFTypeRef?
    guard AXUIElementCopyAttributeValue(app, kAXFocusedWindowAttribute as CFString, &win) == .success, let win,
        CFGetTypeID(win) == AXUIElementGetTypeID(),
        AXUIElementCopyAttributeValue(win as! AXUIElement, kAXTitleAttribute as CFString, &title) == .success
    else { return "" }
    return title as? String ?? ""
}

func attr(_ e: AXUIElement, _ name: String) -> CFTypeRef? {
    var v: CFTypeRef?
    return AXUIElementCopyAttributeValue(e, name as CFString, &v) == .success ? v : nil
}
func element(_ v: CFTypeRef?) -> AXUIElement? {
    guard let v, CFGetTypeID(v) == AXUIElementGetTypeID() else { return nil }
    return (v as! AXUIElement)
}
func role(_ e: AXUIElement) -> String { attr(e, kAXRoleAttribute) as? String ?? "" }

/// Le focus est dans la page ; sinon (barre d'adresse, barre d'outils…) on l'y met.
func focusPage(_ pid: pid_t) -> Bool {
    let app = AXUIElementCreateApplication(pid)
    AXUIElementSetMessagingTimeout(app, 0.5)
    func inPage() -> Bool {
        var e = element(attr(app, kAXFocusedUIElementAttribute))
        for _ in 0..<60 {
            guard let c = e else { return false }
            if role(c) == "AXWebArea" { return true }
            e = element(attr(c, kAXParentAttribute))
        }
        return false
    }
    if inPage() { return true }
    guard let win = element(attr(app, kAXFocusedWindowAttribute)) else { return false }
    var queue = [win]
    var seen = 0
    while !queue.isEmpty, seen < 1500 {
        let e = queue.removeFirst()
        seen += 1
        if role(e) == "AXWebArea" {
            AXUIElementSetAttributeValue(e, kAXFocusedAttribute as CFString, kCFBooleanTrue)
            usleep(80_000)
            return inPage()
        }
        queue += attr(e, kAXChildrenAttribute) as? [AXUIElement] ?? []
    }
    return false
}

var lastScan = "Aucune carte lue"
var warned = false
/// Une version installée n'a pas de terminal : le dernier résultat est dans le menu.
func report(_ s: String) {
    log(s)
    let f = DateFormatter()
    f.dateFormat = "HH:mm:ss"
    lastScan = "\(f.string(from: Date())) · \(s)"
}
func warnAccessibility() {
    guard Bundle.main.bundleIdentifier != nil, !warned else { return }
    warned = true
    DispatchQueue.main.async {
        let a = NSAlert()
        a.messageText = "Carte lue, mais macOS bloque la saisie"
        a.informativeText = "Activez « Passerelle NFC TE018 » dans Réglages › Confidentialité et sécurité › Accessibilité. Si elle y est déjà activée, retirez-la avec « − », puis ajoutez-la de nouveau."
        a.addButton(withTitle: "Ouvrir les réglages")
        a.addButton(withTitle: "Plus tard")
        NSApp.activate(ignoringOtherApps: true)
        if a.runModal() == .alertFirstButtonReturn { delegate.authorize() }
        warned = false
    }
}

func press(_ key: CGKeyCode, _ text: String?) {
    for down in [true, false] {
        guard let e = CGEvent(keyboardEventSource: nil, virtualKey: key, keyDown: down) else { return }
        e.flags = []  // ignore Maj / Cmd éventuellement enfoncées
        if let text {
            let chars = Array(text.utf16)
            e.keyboardSetUnicodeString(stringLength: chars.count, unicodeString: chars)
        }
        e.post(tap: .cghidEventTap)
    }
    usleep(5000)  // bien sous le seuil de 35 ms de KeystrokeDetector
}

func send(_ uid: String) {
    if dryRun { return log("carte \(uid) (essai : rien n'est tapé)") }
    guard AXIsProcessTrusted() else {
        warnAccessibility()
        return report("carte \(uid) ignorée : autorisation Accessibilité manquante")
    }
    let app = NSWorkspace.shared.frontmostApplication
    guard let id = app?.bundleIdentifier, browsers.contains(id) else {
        return report("carte \(uid) ignorée : \(app?.localizedName ?? "?") au premier plan, pas un navigateur")
    }
    guard !IsSecureEventInputEnabled() else { return report("carte \(uid) ignorée : saisie de mot de passe en cours") }
    guard let app, focusedTitle(app.processIdentifier).contains("Caisse TE018") else {
        return report("carte \(uid) ignorée : la fenêtre active n'est pas la caisse")
    }
    guard focusPage(app.processIdentifier) else {
        NSSound.beep()
        return report("carte \(uid) ignorée : cliquez dans la page de la caisse puis reposez la carte")
    }
    for c in uid { press(0, String(c)) }
    press(CGKeyCode(kVK_Return), nil)
    report("carte \(uid) envoyée à \(app.localizedName ?? id)")
}

// ─── Lien public de la carte (plan 20) ─────────────────────────────────────

/// Appairage : URL de la caisse + jeton d'appareil (Paramètres › Lecteur de cartes USB).
struct Pairing {
    static let defaults = UserDefaults.standard
    static var server: String? { defaults.string(forKey: "serverURL") }
    static var token: String? { defaults.string(forKey: "deviceToken") }
    static var isPaired: Bool { server != nil && token != nil }
    /// `scoutwallet-bridge://pair?url=…&token=…` → enregistré ; renvoie l'URL de la caisse ou nil.
    static func pair(_ link: String) -> String? {
        guard let c = URLComponents(string: link.trimmingCharacters(in: .whitespacesAndNewlines)),
            c.scheme == "scoutwallet-bridge", c.host == "pair",
            let url = c.queryItems?.first(where: { $0.name == "url" })?.value,
            let token = c.queryItems?.first(where: { $0.name == "token" })?.value,
            url.hasPrefix("http"), token.count >= 20
        else { return nil }
        defaults.set(url, forKey: "serverURL")
        defaults.set(token, forKey: "deviceToken")
        return url
    }
    static func forget() {
        defaults.removeObject(forKey: "serverURL")
        defaults.removeObject(forKey: "deviceToken")
    }
}

var lastLink = "Lien : aucune carte programmée"
func reportLink(_ s: String) {
    log(s)
    let f = DateFormatter()
    f.dateFormat = "HH:mm:ss"
    lastLink = "\(f.string(from: Date())) · \(s)"
}

func apdu(_ reader: String, _ bytes: [UInt8]) -> [UInt8]? {
    var out = [UInt8](repeating: 0, count: 64)
    let n = Int(nfc_apdu(reader, bytes, UInt32(bytes.count), &out, UInt32(out.count)))
    return n < 0 ? nil : Array(out.prefix(n))
}
/// Zone utilisateur NTAG213 : pages 4 à 39 (144 octets), lues par 4 pages (`FF B0 00 page 10`).
func readUserMemory(_ reader: String) -> [UInt8]? {
    var data: [UInt8] = []
    for page in stride(from: 4, to: 40, by: 4) {
        guard let chunk = apdu(reader, [0xFF, 0xB0, 0x00, UInt8(page), 0x10]), chunk.count == 16 else { return nil }
        data += chunk
    }
    return data
}
func writePage(_ reader: String, _ page: Int, _ bytes: ArraySlice<UInt8>) -> Bool {
    apdu(reader, [0xFF, 0xD6, 0x00, UInt8(page), 0x04] + bytes) != nil
}
func hex(_ b: [UInt8]) -> String { b.map { String(format: "%02x", $0) }.joined() }
func bytes(_ h: Substring) -> [UInt8]? {
    guard h.count % 2 == 0 else { return nil }
    var out: [UInt8] = []
    var i = h.startIndex
    while i < h.endIndex {
        let j = h.index(i, offsetBy: 2)
        guard let v = UInt8(h[i..<j], radix: 16) else { return nil }
        out.append(v)
        i = j
    }
    return out
}

/// POST /api/bridge/card-link (form) → (code HTTP, corps), synchrone (délai 4 s).
func askServer(uid: String, ndef: [UInt8]) -> (Int, String)? {
    guard let server = Pairing.server, let token = Pairing.token,
        let url = URL(string: server + "/api/bridge/card-link")
    else { return nil }
    var req = URLRequest(url: url, timeoutInterval: 4)
    req.httpMethod = "POST"
    req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
    req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
    req.httpBody = "uid=\(uid)&ndef=\(hex(ndef))".data(using: .utf8)
    var result: (Int, String)?
    let done = DispatchSemaphore(value: 0)
    URLSession.shared.dataTask(with: req) { data, res, _ in
        if let http = res as? HTTPURLResponse {
            result = (http.statusCode, String(data: data ?? Data(), encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? "")
        }
        done.signal()
    }.resume()
    _ = done.wait(timeout: .now() + 5)
    return result
}

/// Lit la zone NDEF, demande au serveur le contenu attendu, écrit si besoin, relit et confirme.
func programLink(_ reader: String, _ uid: String) {
    guard Pairing.isPaired, !dryRun else { return }
    for attempt in 0..<2 {
        guard let current = readUserMemory(reader) else { return reportLink("carte \(uid) : lecture de la mémoire impossible") }
        guard let (status, body) = askServer(uid: uid, ndef: current) else { return reportLink("serveur injoignable") }
        if status == 401 { return reportLink("appairage refusé (jeton révoqué ?) : appairez de nouveau") }
        if status == 404 { return }  // carte inconnue ou en stock : rien à inscrire
        if body == "ok" { return attempt == 0 ? () : reportLink("carte \(uid) : lien programmé et vérifié") }
        let parts = body.split(separator: " ")
        guard status == 200, parts.count == 3, parts[0] == "write", let cc = bytes(parts[1]), let data = bytes(parts[2]),
            attempt == 0
        else { return reportLink("carte \(uid) : relecture non conforme, nouvel essai au prochain passage") }
        // Capability Container (page 3) : zone à programmation unique, écrite seulement si elle est vierge.
        if let page3 = apdu(reader, [0xFF, 0xB0, 0x00, 0x03, 0x04])?.prefix(4), page3.allSatisfy({ $0 == 0 }) {
            _ = writePage(reader, 3, cc[0..<4])
        }
        for (i, page) in stride(from: 0, to: data.count, by: 4).enumerated() {
            guard writePage(reader, 4 + i, data[page..<page + 4]) else {
                return reportLink("carte \(uid) retirée trop tôt : reposez-la")
            }
        }
    }
}

guard let initial = listReaders() else {
    log("service carte à puce (PC/SC) inaccessible")
    exit(1)
}
let readersText = { (r: [String]) in r.isEmpty ? "aucun" : r.joined(separator: ", ") }
// Une seule passerelle à la fois : sinon chaque carte serait tapée deux fois.
if !dryRun && !checkOnly {
    let lock = open(NSTemporaryDirectory() + "te018-nfc-bridge.lock", O_CREAT | O_RDWR, 0o600)
    if lock >= 0, flock(lock, LOCK_EX | LOCK_NB) != 0 {
        log("une passerelle tourne déjà (icône dans la barre des menus) : quittez-la d'abord")
        exit(1)
    }
}
let prompt = kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String
let trusted = AXIsProcessTrustedWithOptions([prompt: !dryRun && !checkOnly] as CFDictionary)
log("lecteurs : \(readersText(initial))")
log("autorisation Accessibilité : \(trusted ? "oui" : "NON (Réglages › Confidentialité et sécurité › Accessibilité)")")
if checkOnly { exit(initial.isEmpty ? 1 : 0) }
log("passerelle prête, Ctrl+C pour arrêter")

/// Carte posée sur chaque lecteur : envoyée une seule fois tant qu'elle n'est pas retirée.
var handled: [String: Bool] = [:]
var failures: [String: Int] = [:]
var known: [String] = initial
func poll() {
    guard let readers = listReaders() else { return }
    if readers != known {
        log("lecteurs : \(readersText(readers))")
        known = readers
    }
    for r in handled.keys where !readers.contains(r) { handled[r] = nil }
    for reader in readers {
        let present = nfc_present(reader) == 1
        guard present else {
            handled[reader] = false
            failures[reader] = 0
            continue
        }
        if handled[reader] == true { continue }
        if let uid = readUid(reader) {
            handled[reader] = true
            send(uid)
            programLink(reader, uid)
        } else {
            failures[reader, default: 0] += 1
            if failures[reader] == 8 {
                handled[reader] = true
                log("carte illisible ou identifiant non pris en charge : retirez-la et reposez-la")
            }
        }
    }
}

/// Icône de la barre des menus : état, ouverture à la session, quitter.
final class Delegate: NSObject, NSApplicationDelegate, NSMenuDelegate {
    var item: NSStatusItem?
    /// Lien d'appairage ouvert depuis Paramètres (`scoutwallet-bridge://pair?…`, déclaré dans Info.plist).
    func applicationWillFinishLaunching(_ n: Notification) {
        NSAppleEventManager.shared().setEventHandler(
            self, andSelector: #selector(handleURL(_:reply:)), forEventClass: AEEventClass(kInternetEventClass),
            andEventID: AEEventID(kAEGetURL))
    }
    @objc func handleURL(_ event: NSAppleEventDescriptor, reply: NSAppleEventDescriptor) {
        guard let link = event.paramDescriptor(forKeyword: keyDirectObject)?.stringValue else { return }
        confirmPairing(Pairing.pair(link))
    }
    func confirmPairing(_ server: String?) {
        let a = NSAlert()
        a.messageText = server != nil ? "Passerelle appairée" : "Lien d'appairage invalide"
        a.informativeText = server.map { "Les cartes posées sur le lecteur recevront le lien de consultation du solde (\($0))." }
            ?? "Copiez le lien affiché dans Paramètres › Lecteur de cartes USB, puis réessayez."
        NSApp.activate(ignoringOtherApps: true)
        a.runModal()
    }
    @objc func pastePairing() {
        confirmPairing(NSPasteboard.general.string(forType: .string).flatMap(Pairing.pair))
    }
    @objc func forgetPairing() { Pairing.forget() }
    func applicationDidFinishLaunching(_ n: Notification) {
        Timer.scheduledTimer(withTimeInterval: 0.15, repeats: true) { _ in poll() }
        guard Bundle.main.bundleIdentifier != nil else { return }
        item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        item?.button?.image = NSImage(systemSymbolName: "wave.3.right", accessibilityDescription: "Passerelle NFC TE018")
        item?.menu = NSMenu()
        item?.menu?.delegate = self
    }
    func menuNeedsUpdate(_ menu: NSMenu) {
        menu.removeAllItems()
        menu.addItem(withTitle: "Lecteur : \(readersText(known))", action: nil, keyEquivalent: "")
        if !AXIsProcessTrusted() {
            menu.addItem(withTitle: "Autoriser l'accès (Accessibilité)…", action: #selector(authorize), keyEquivalent: "").target = self
        }
        menu.addItem(withTitle: lastScan, action: nil, keyEquivalent: "")
        menu.addItem(withTitle: Pairing.server.map { "Appairée : \($0)" } ?? "Non appairée (le lien des cartes n'est pas programmé)", action: nil, keyEquivalent: "")
        if Pairing.isPaired {
            menu.addItem(withTitle: lastLink, action: nil, keyEquivalent: "")
            menu.addItem(withTitle: "Oublier l'appairage", action: #selector(forgetPairing), keyEquivalent: "").target = self
        }
        menu.addItem(withTitle: "Coller le lien d'appairage", action: #selector(pastePairing), keyEquivalent: "").target = self
        menu.addItem(withTitle: "Accessibilité : \(AXIsProcessTrusted() ? "autorisée" : "NON autorisée")", action: nil, keyEquivalent: "")
        let login = menu.addItem(withTitle: "Ouvrir à la connexion", action: #selector(toggleLogin), keyEquivalent: "")
        login.target = self
        login.state = SMAppService.mainApp.status == .enabled ? .on : .off
        menu.addItem(.separator())
        menu.addItem(withTitle: "Quitter", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "")
    }
    @objc func authorize() {
        NSWorkspace.shared.open(URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility")!)
    }
    @objc func toggleLogin() {
        do {
            if SMAppService.mainApp.status == .enabled { try SMAppService.mainApp.unregister() }
            else { try SMAppService.mainApp.register() }
        } catch { log("ouverture à la connexion : \(error.localizedDescription)") }
    }
}

let delegate = Delegate()
NSApplication.shared.setActivationPolicy(.accessory)
NSApplication.shared.delegate = delegate
NSApplication.shared.run()
