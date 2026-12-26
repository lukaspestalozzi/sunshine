import UIKit
import WebKit

/// The one screen of the shell: the page over the whole window.
final class PageScreen: UIViewController, WKNavigationDelegate, WKUIDelegate {
    /// Links open in the phone's browser. The tests put something else in its place.
    var openLink: @MainActor (URL) -> Void = { UIApplication.shared.open($0) }

    let address: PageAddress
    let internet: Internet
    /// A launch begins anew with the last view, a return restores everything (VIEW-4, VIEW-5).
    private var isLaunch = true

    private(set) lazy var webView: WKWebView = {
        let configuration = WKWebViewConfiguration()
        configuration.setURLSchemeHandler(address, forURLScheme: PageAddress.scheme)
        configuration.userContentController.add(PageState(), name: "sunshineState")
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

    init(gates: [Server: Gate], internet: Internet) {
        address = PageAddress(gates: gates)
        self.internet = internet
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
        registerForTraitChanges([UITraitPreferredContentSizeCategory.self]) { (screen: PageScreen, _) in
            screen.tell("sunshinewindow")
        }
        internet.changed = { [weak self] in self?.tell("sunshineonline") }
    }

    /// Starts the page anew.
    func open(isLaunch: Bool) {
        self.isLaunch = isLaunch
        setStartScripts()
        webView.load(URLRequest(url: PageAddress.page))
    }

    /// The page alone has ended, which is no launch (AD-11).
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        open(isLaunch: false)
    }

    /// The page's links ask for a new tab. None opens in the app, which stays as it was (VIEW-2).
    func webView(
        _ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let url = action.request.url { openLink(url) }
        return nil
    }

    /// What the shell tells the page (`app/src/platform/shell.ts`). The web view itself tells it the safe area.
    private var script: String {
        let size = UIFontMetrics(forTextStyle: .body).scaledValue(for: 100, compatibleWith: traitCollection)
        // A text in JSON is one in JavaScript, too.
        let kept = PageState.last.map { String(decoding: try! JSONEncoder().encode($0), as: UTF8.self) }
        return """
            window.sunshineWindow = { textScale: \(size / 100) };
            window.sunshineOnline = \(internet.isThere);
            window.sunshineStart = { isLaunch: \(isLaunch), kept: \(kept ?? "null") };
            """
    }

    private func tell(_ event: String) {
        setStartScripts()
        webView.evaluateJavaScript("\(script) dispatchEvent(new Event('\(event)'))")
    }

    private func setStartScripts() {
        let scripts = webView.configuration.userContentController
        scripts.removeAllUserScripts()
        #if targetEnvironment(simulator)
            let uniforms = Bundle.main.url(forResource: "uniforms", withExtension: "js")!
            scripts.addUserScript(
                WKUserScript(source: try! String(contentsOf: uniforms, encoding: .utf8), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        #endif
        let diag = Bundle.main.url(forResource: "diag", withExtension: "js")!
        scripts.addUserScript(
            WKUserScript(source: try! String(contentsOf: diag, encoding: .utf8), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        scripts.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }
}
