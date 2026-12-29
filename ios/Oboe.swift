import AVFoundation
import SwiftUI
import UserNotifications
import WebKit

@main
struct OboeApp: App {
    var body: some Scene {
        WindowGroup { Screen().ignoresSafeArea() }
    }
}

struct Screen: UIViewRepresentable {
    func makeCoordinator() -> Phone { Phone() }
    func makeUIView(context: Context) -> WKWebView { context.coordinator.web }
    func updateUIView(_ view: WKWebView, context: Context) {}
}

/// Shows the pages in `www` and gives them the phone features a web page lacks.
/// `call(op, data)` in app.js ends up in `run(_:_:)` below.
@MainActor
final class Phone: NSObject, WKScriptMessageHandlerWithReply, WKNavigationDelegate {
    let web = WKWebView(frame: .zero, configuration: WKWebViewConfiguration())
    private let files = FileManager.default
    private let folder = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
    private let speaker = AVSpeechSynthesizer()

    private var saveFile: URL { folder.appendingPathComponent("oboe.json") }

    override init() {
        super.init()
        web.configuration.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "oboe")
        web.navigationDelegate = self
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        // The page's own background, so the app does not flash white as it opens
        web.isOpaque = false
        web.backgroundColor = UIColor { traits in
            traits.userInterfaceStyle == .dark
                ? UIColor(red: 0.059, green: 0.071, blue: 0.078, alpha: 1)
                : UIColor(red: 0.875, green: 0.878, blue: 0.867, alpha: 1)
        }
        // Speak even when the phone is on silent, without stopping music
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio, options: .mixWithOthers)
        showPage()
    }

    private func showPage() {
        let www = Bundle.main.bundleURL.appendingPathComponent("www", isDirectory: true)
        web.loadFileURL(www.appendingPathComponent("index.html"), allowingReadAccessTo: www)
    }

    // iOS can discard the page while the app is in the background, leaving a blank screen
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { showPage() }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        guard let data = message.body as? [String: Any], let op = data["op"] as? String else {
            return (nil, "Unreadable message")
        }
        do {
            return (try await run(op, data), nil)
        } catch {
            return (nil, error.localizedDescription)
        }
    }

    private func run(_ op: String, _ data: [String: Any]) async throws -> Any? {
        let text = data["text"] as? String ?? ""
        switch op {
        case "load": return try load(backup: data["backup"] as? Bool ?? false)
        case "save": try save(text, backup: data["backup"] as? Bool ?? false)
        case "speak": return speak(text, rate: data["rate"] as? Double ?? 1)
        case "share": try share(text, name: data["name"] as? String ?? "oboe.json")
        case "haptic": UIImpactFeedbackGenerator(style: data["kind"] as? String == "soft" ? .soft : .light).impactOccurred()
        case "remind": return try await remind(at: data["time"] as? String ?? "")
        default: throw CocoaError(.featureUnsupported)
        }
        return nil
    }

    // MARK: - Saving

    private func backups() -> [URL] {
        let all = (try? files.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
        return all.filter { $0.lastPathComponent.hasPrefix("backup-") }.sorted { $0.lastPathComponent < $1.lastPathComponent }
    }

    private func load(backup: Bool) throws -> String? {
        if backup {
            // The page asks for this only when oboe.json could not be read, so keep that file aside
            let damaged = folder.appendingPathComponent("oboe-damaged.json")
            try? files.removeItem(at: damaged)
            try? files.copyItem(at: saveFile, to: damaged)
            return try backups().last.map { try String(contentsOf: $0, encoding: .utf8) }
        }
        guard files.fileExists(atPath: saveFile.path) else { return nil }
        return try String(contentsOf: saveFile, encoding: .utf8)
    }

    private func save(_ text: String, backup: Bool) throws {
        guard !text.isEmpty else { throw CocoaError(.fileWriteUnknown) }
        let bytes = Data(text.utf8)
        try bytes.write(to: saveFile, options: .atomic)
        guard backup else { return }
        let day = Date.now.formatted(.iso8601.year().month().day())
        try bytes.write(to: folder.appendingPathComponent("backup-\(day).json"), options: .atomic)
        for old in backups().dropLast(7) { try? files.removeItem(at: old) }
    }

    // MARK: - Phone features

    private func speak(_ text: String, rate: Double) -> Bool {
        // A better voice is used once it has been downloaded in the Settings app
        let better = AVSpeechSynthesisVoice.speechVoices()
            .filter { $0.language == "ja-JP" && $0.quality != .default }
            .max { $0.quality.rawValue < $1.quality.rawValue }
        guard let voice = better ?? AVSpeechSynthesisVoice(language: "ja-JP") else { return false }
        let line = AVSpeechUtterance(string: text)
        line.voice = voice
        line.rate = AVSpeechUtteranceDefaultSpeechRate * Float(rate)
        speaker.stopSpeaking(at: .immediate)
        speaker.speak(line)
        return true
    }

    private func share(_ text: String, name: String) throws {
        let file = files.temporaryDirectory.appendingPathComponent((name as NSString).lastPathComponent)
        try Data(text.utf8).write(to: file, options: .atomic)
        let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = web
        sheet.popoverPresentationController?.sourceRect = CGRect(x: web.bounds.midX, y: web.bounds.midY, width: 1, height: 1)
        web.window?.rootViewController?.present(sheet, animated: true)
    }

    private func remind(at time: String) async throws -> Bool {
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: ["daily"])
        let parts = time.split(separator: ":").compactMap { Int($0) }
        guard parts.count >= 2 else { return true }
        guard try await center.requestAuthorization(options: [.alert, .sound]) else { return false }
        let content = UNMutableNotificationContent()
        content.title = "Time for some Japanese"
        content.body = "Your cards for today are ready."
        content.sound = .default
        let trigger = UNCalendarNotificationTrigger(dateMatching: DateComponents(hour: parts[0], minute: parts[1]), repeats: true)
        try await center.add(UNNotificationRequest(identifier: "daily", content: content, trigger: trigger))
        return true
    }
}
