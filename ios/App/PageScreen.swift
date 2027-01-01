import UIKit
import WebKit

/// The one screen of the shell: the page over the whole window.
final class PageScreen: UIViewController, WKNavigationDelegate, WKUIDelegate, UIGestureRecognizerDelegate {
    /// Links open in the phone's browser. The tests put something else in its place.
    var openLink: @MainActor (URL) -> Void = { UIApplication.shared.open($0) }

    let address: PageAddress
    let internet: Internet
    let locator: Locator
    /// The tests begin with none.
    var ends = PageEnds()
    /// A launch begins anew with the last view, a return restores everything (VIEW-4, VIEW-5).
    private var isLaunch = true

    /// What the page sends (`app/src/platform/shell.ts`).
    private var inboxes: [String: @MainActor (String) -> Void] {
        [
            "sunshineState": { Kept.state.text = $0 },
            "sunshineSettings": { Kept.settings.text = $0 },
            "sunshineBack": { [weak self] in self?.backSwipe.isEnabled = $0 == "true" },
            "sunshineScreenOn": { UIApplication.shared.isIdleTimerDisabled = $0 == "true" },
            "sunshineTilesLimit": { [weak self] in
                Kept.tilesLimit.text = $0
                self?.address.services.tiles.values.forEach { $0.limit(Kept.tilesLimitBytes) }
            },
            "sunshineClearTiles": { [weak self] _ in Task { await self?.clearKeptTiles() } },
            "sunshineAddRegion": { [weak self] in
                guard let services = self?.address.services else { return }
                services.regions.add(Self.read($0))
                Task { await services.storage.look() }
            },
            "sunshineChangeRegion": { [weak self] in self?.address.services.regions.change(Self.read($0)) },
            "sunshineDeleteRegion": { [weak self] in self?.address.services.regions.delete(Int($0)!) },
            "sunshineShelve": { [weak self] in
                self?.address.services.shelves.put(Self.read($0))
            },
            "sunshineClearShelves": { [weak self] _ in
                self?.address.services.shelves.clear { self?.answer("sunshineshelvescleared", String($0)) }
            },
            "sunshinePickDate": { [weak self] in self?.pick(.date, $0) },
            "sunshinePickTime": { [weak self] in self?.pick(.time, $0) },
            "sunshineAskLocation": { [weak self] _ in self?.locator.ask() },
            "sunshinePosition": { [weak self] in self?.locator.give($0) },
            // Apps can open their own page only (APPLE-2).
            "sunshineOpenSettings": { [weak self] _ in self?.openLink(URL(string: UIApplication.openSettingsURLString)!) },
        ]
    }

    /// What the page sends as JSON.
    private static func read<Content: Decodable>(_ text: String) -> Content {
        try! JSONDecoder().decode(Content.self, from: Data(text.utf8))
    }

    private func pick(_ kind: PickerSheet.Kind, _ text: String) {
        // A second tap on the button can arrive while the sheet opens.
        guard presentedViewController == nil else { return }
        let picker = PickerSheet(kind, text) { [weak self] chosen in
            self?.answer("sunshinepicked", chosen.map { "'\($0)'" } ?? "null")
        }
        present(picker.sheet(), animated: true)
    }

    /// An event with an answer, which is JavaScript.
    private func answer(_ event: String, _ detail: String) {
        webView.evaluateJavaScript("dispatchEvent(new CustomEvent('\(event)', { detail: \(detail) }))")
    }

    private func clearKeptTiles() async {
        var isDone = true
        for tiles in address.services.tiles.values where await !tiles.clear() { isDone = false }
        answer("sunshinecleared", String(isDone))
    }

    /// The iPhone's own way back, only while a page is open (APPLE-3).
    private lazy var backSwipe: UIScreenEdgePanGestureRecognizer = {
        let swipe = UIScreenEdgePanGestureRecognizer(target: self, action: #selector(goBack))
        swipe.edges = .left
        swipe.delegate = self
        return swipe
    }()

    private(set) lazy var webView: WKWebView = {
        let configuration = WKWebViewConfiguration()
        configuration.setURLSchemeHandler(address, forURLScheme: PageAddress.scheme)
        for (name, take) in inboxes { configuration.userContentController.add(Inbox(take), name: name) }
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

    init(_ services: Services, internet: Internet, locator: Locator = Locator()) {
        address = PageAddress(services)
        self.internet = internet
        self.locator = locator
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) {
        fatalError("The app has no storyboard")
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        webView.frame = view.bounds
        webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(webView)
        // Not at the web view, which holds back every gesture of its own until the page has looked at the touch.
        view.addGestureRecognizer(backSwipe)
        registerForTraitChanges([UITraitPreferredContentSizeCategory.self]) { (screen: PageScreen, _) in
            screen.tell("sunshinewindow")
        }
        internet.changed = { [weak self] in
            self?.address.services.regions.look()
            self?.tell("sunshineonline")
        }
        locator.changed = { [weak self] in self?.tell("sunshinelocation") }
        locator.asked = { [weak self] in self?.answer("sunshinelocationasked", "'\($0)'") }
        locator.found = { [weak self] in self?.answer("sunshineposition", $0) }
        NotificationCenter.default.addObserver(
            self, selector: #selector(readerChanged), name: UIAccessibility.voiceOverStatusDidChangeNotification, object: nil)
    }

    @objc private func readerChanged() {
        tell("sunshinewindow")
    }

    /// Starts the page anew. The tests have pages of their own.
    func open(_ page: URL = PageAddress.page, isLaunch: Bool) {
        self.isLaunch = isLaunch
        // A picker would answer a page that didn't ask.
        if presentedViewController != nil { dismiss(animated: false) }
        backSwipe.isEnabled = false
        UIApplication.shared.isIdleTimerDisabled = false
        locator.give("stop")
        address.services.regions.changed = { [weak self] in
            self?.address.services.background.look()
            self?.tell("sunshineregions")
        }
        address.services.tiles[.winter]?.gate.slowedChanged = { [weak self] in self?.tell("sunshineslowed") }
        setStartScripts()
        webView.load(URLRequest(url: page))
    }

    /// The iPhone may have come to another time zone meanwhile (CLOCK-1), and its user to another choice for the location.
    func comeBack() {
        NSTimeZone.resetSystemTimeZone()
        tell("sunshinetimezone")
        locator.isInFront = true
        Task { await locator.look() }
        address.services.gates.forEach { $0.comeToFront() }
        address.services.background.comeToFront()
    }

    func goAway() {
        locator.isInFront = false
        address.services.gates.forEach { $0.goToBackground() }
        address.services.background.goToBackground()
    }

    /// The page alone has ended, which is no launch (AD-11). The overlay needs the most memory, so a page that ends again and
    /// again goes on without it.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        if ends.areTooMany(with: .now) { Kept.switchOverlayOff() }
        open(isLaunch: false)
    }

    /// Nothing but the page opens in here (VIEW-2). A new tab has no frame yet, and `createWebViewWith` is asked for it next.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard action.targetFrame != nil, let url = action.request.url, let scheme = url.scheme else { return .allow }
        // The tests' empty page is `about:blank`.
        if [PageAddress.scheme, "about"].contains(scheme) { return .allow }
        if action.navigationType == .linkActivated, ["http", "https"].contains(scheme) { openLink(url) }
        return .cancel
    }

    /// The page's links ask for a new tab. None opens in the app, which stays as it was (VIEW-2).
    func webView(
        _ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let url = action.request.url { openLink(url) }
        return nil
    }

    @objc private func goBack(_ swipe: UIScreenEdgePanGestureRecognizer) {
        switch swipe.state {
        case .began: send("sunshineswipe")
        // A finger that turns round before it lifts leaves the page open, as in every other app.
        case .ended where swipe.velocity(in: view).x >= 0: send("sunshineback")
        default: break
        }
    }

    /// The web view's own gestures don't stop the swipe.
    func gestureRecognizer(_ swipe: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool {
        true
    }

    /// What the shell tells the page (`app/src/platform/shell.ts`). The web view itself tells it the safe area.
    private var script: String {
        let size = UIFontMetrics(forTextStyle: .body).scaledValue(for: 100, compatibleWith: traitCollection)
        return """
            window.sunshineWindow = { textScale: \(size / 100), isReadAloud: \(UIAccessibility.isVoiceOverRunning) };
            window.sunshineOnline = \(internet.isThere);
            window.sunshineSlowed = \(address.services.tiles[.winter]?.gate.isSlowed == true);
            window.sunshineTimeZone = '\(TimeZone.current.identifier)';
            window.sunshineRegions = \(address.services.regions.content);
            window.sunshineLocation = { access: '\(locator.access)', isOn: \(locator.isOn) };
            window.sunshineStart = { isLaunch: \(isLaunch), kept: \(Kept.state.script), settings: \(Kept.settings.script) };
            """
    }

    private func tell(_ event: String) {
        setStartScripts()
        send(event, after: script)
    }

    private func send(_ event: String, after script: String = "") {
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
        scripts.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }
}

/// Takes the texts that the page sends under one name.
private final class Inbox: NSObject, WKScriptMessageHandler {
    private let take: @MainActor (String) -> Void

    init(_ take: @escaping @MainActor (String) -> Void) {
        self.take = take
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        take(message.body as! String)
    }
}
