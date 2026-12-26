import WebKit

/// Keeps what the page wants to find again at its next start (`app/src/platform/shell.ts`). The iPhone's backup includes
/// it, as the app's other settings (PRIVACY-3).
final class PageState: NSObject, WKScriptMessageHandler {
    static var last: String? {
        get { UserDefaults.standard.string(forKey: "state") }
        set { UserDefaults.standard.set(newValue, forKey: "state") }
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        Self.last = message.body as? String
    }
}
