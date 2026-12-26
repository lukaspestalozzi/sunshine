import UIKit
import WebKit

/// The one screen of the shell: the page over the whole window.
final class PageScreen: UIViewController, WKNavigationDelegate {
    private let gate: Gate
    private(set) lazy var webView: WKWebView = {
        let configuration = WKWebViewConfiguration()
        configuration.setURLSchemeHandler(PageAddress(gate: gate), forURLScheme: PageAddress.scheme)
        let view = WKWebView(frame: .zero, configuration: configuration)
        view.navigationDelegate = self
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.scrollView.isScrollEnabled = false
        #if TESTING
        view.isInspectable = true
        #endif
        return view
    }()

    init(gate: Gate) {
        self.gate = gate
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) {
        fatalError("The app has no storyboard")
    }

    override func loadView() {
        view = webView
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        setWindowScript()
        registerForTraitChanges([UITraitPreferredContentSizeCategory.self]) { (screen: PageScreen, _) in
            screen.setWindowScript()
            screen.webView.evaluateJavaScript("\(screen.windowScript); dispatchEvent(new Event('sunshinewindow'))")
        }
        webView.load(URLRequest(url: PageAddress.page))
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.load(URLRequest(url: PageAddress.page))
    }

    /// What the page knows of the window (`app/src/platform/shell.ts`). The web view itself tells it the safe area.
    private var windowScript: String {
        let size = UIFontMetrics(forTextStyle: .body).scaledValue(for: 100, compatibleWith: traitCollection)
        return "window.sunshineWindow = { textScale: \(size / 100) }"
    }

    private func setWindowScript() {
        let scripts = webView.configuration.userContentController
        scripts.removeAllUserScripts()
        #if targetEnvironment(simulator)
            let uniforms = Bundle.main.url(forResource: "uniforms", withExtension: "js")!
            scripts.addUserScript(
                WKUserScript(source: try! String(contentsOf: uniforms, encoding: .utf8), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        #endif
        scripts.addUserScript(WKUserScript(source: windowScript, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }
}
