import UIKit
import WebKit

/// The one screen of the shell: the page over the whole window.
final class PageScreen: UIViewController, WKNavigationDelegate, WKUIDelegate {
    /// Links open in the phone's browser. The tests put something else in its place.
    var openLink: @MainActor (URL) -> Void = { UIApplication.shared.open($0) }

    private(set) lazy var webView: WKWebView = {
        let configuration = WKWebViewConfiguration()
        configuration.setURLSchemeHandler(PageAddress(), forURLScheme: PageAddress.scheme)
        let view = WKWebView(frame: .zero, configuration: configuration)
        view.navigationDelegate = self
        view.uiDelegate = self
        // A long press on a link would show the other website in here.
        view.allowsLinkPreview = false
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.scrollView.isScrollEnabled = false
        #if TESTING
        view.isInspectable = true
        #endif
        return view
    }()

    init() {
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

    /// The page's links ask for a new tab. None opens in the app, which stays as it was (VIEW-2).
    func webView(
        _ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let url = action.request.url { openLink(url) }
        return nil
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
