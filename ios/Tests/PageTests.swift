import WebKit
import XCTest

@testable import Sunshine

/// The page inside the shell's web view.
@MainActor
final class PageTests: XCTestCase {
    /// The app's own screen as after a fresh install, with this page loaded anew. `rule` is for the tile server.
    private func screen(showing address: URL = PageAddress.page, rule: TileServer.Rule? = nil) async throws -> PageScreen {
        let screen = try await emptyScreen()
        let app = UIApplication.shared.delegate as! AppDelegate
        screen.address.gates = app.newGates(in: .temporaryDirectory.appending(path: UUID().uuidString))
        PageState.last = nil
        try await TileServer.reset()
        if let rule { try await TileServer.setRule(rule) }
        if address == PageAddress.page {
            screen.open(isLaunch: true)
        } else {
            screen.webView.load(URLRequest(url: address))
        }
        try await eventually("the page") { screen.webView.url == address && !screen.webView.isLoading }
        // The iPhone may say so before the page has drawn anything.
        if address == PageAddress.page { try await eventually("the first view") { try await coordinates(screen) != nil } }
        return screen
    }

    /// TEMPORARY: does the page ever say that it is loaded while it is empty, and does it stay so?
    func testDiagOpens() async throws {
        var seen: [String: Int] = [:]
        let state = "[document.readyState, document.URL, document.querySelector('.pill') !== null, document.styleSheets.length].join()"
        for _ in 0..<150 {
            let screen = try await emptyScreen()
            PageState.last = nil
            screen.open(isLaunch: true)
            var polls = 0
            while !(screen.webView.url == PageAddress.page && !screen.webView.isLoading) {
                polls += 1
                try await Task.sleep(for: .milliseconds(20))
            }
            var first = try await screen.webView.evaluateJavaScript(state) as! String
            if !first.contains("true") {
                let start = ContinuousClock.now
                var last = first
                while !last.contains("true"), ContinuousClock.now - start < .seconds(10) {
                    try await Task.sleep(for: .milliseconds(20))
                    last = (try? await screen.webView.evaluateJavaScript(state) as? String) ?? "no answer"
                }
                first += " after \(polls) looks; then \(last) after \(ContinuousClock.now - start)"
            }
            seen[first, default: 0] += 1
        }
        for (what, count) in seen { print("PAUSE DIAG", count, what) }
    }

    /// Opens the page of the app again, and waits until it shows this view.
    private func reopen(_ screen: PageScreen, isLaunch: Bool, at view: String?) async throws {
        try await run("window.before = 'the last page'", on: screen)
        screen.open(isLaunch: isLaunch)
        try await eventually("the view") { try await newCoordinates(screen) == view }
    }

    /// The coordinates, as soon as the page is another one than the last. While it is being replaced, it says nothing.
    private func newCoordinates(_ screen: PageScreen) async throws -> String? {
        let script = "window.before === undefined ? document.querySelector('.pill')?.textContent ?? null : null"
        return try? await screen.webView.evaluateJavaScript(script) as? String
    }

    @discardableResult
    private func run(_ script: String, on screen: PageScreen) async throws -> Any? {
        try await screen.webView.callAsyncJavaScript(script, contentWorld: .page)
    }

    private func coordinates(_ screen: PageScreen) async throws -> String? {
        try await screen.webView.evaluateJavaScript("document.querySelector('.pill')?.textContent ?? null") as? String
    }

    /// AD-3, AD-4, AD-5: tiles through the shell, for the page and for one of our own workers.
    func testContractOfThePort() async throws {
        let results = try await results(of: "index.html")
        print("CONTRACT", results)
        XCTAssertGreaterThanOrEqual(results.count, 7)
        for (check, result) in results { XCTAssertEqual(result, "pass", check) }
    }

    /// INV-2, E01-REQ-16: with the code of the app, in the phone's own web view.
    func testTheApprovedCases() async throws {
        let results = try await results(of: "cases.html").filter { !$0.value.hasPrefix("No code for the kind") }
        print("CASES", results.count, "run,", results.values.filter { $0 == "pass" }.count, "pass")
        XCTAssertEqual(results.count, 24)
        for (name, result) in results { XCTAssertEqual(result, "pass", name) }
    }

    /// The results of one of the tests' own pages (`app/contract`), by the name of the check.
    private func results(of page: String) async throws -> [String: String] {
        let screen = try await screen(showing: URL(string: "sunshine://app/dist-contract/contract/\(page)")!)
        try await eventually("the page \(page)") { screen.webView.title == "done" }
        let text = try await screen.webView.evaluateJavaScript("document.body.textContent") as! String
        return try JSONDecoder().decode([String: String].self, from: Data(text.utf8))
    }

    private func altitude(_ screen: PageScreen) async throws -> String? {
        try await screen.webView.evaluateJavaScript("document.querySelector('.altitude')?.textContent ?? null") as? String
    }

    /// E01-REQ-16, at the points of `ref-31` to `ref-33`.
    func testTheHeightsOfThreeSummits() async throws {
        for (lat, lon, heights) in [
            (46.53679, 7.96258, 4148...4159), (46.57755, 8.00522, 3957...3968), (46.53729, 8.12618, 4263...4274),
        ] {
            let screen = try await screen()
            try await goTo(lat, lon, on: screen)
            let place = try await coordinates(screen)!
            let numbers = place.split(whereSeparator: { !$0.isNumber && $0 != "." }).compactMap { Double($0) }
            XCTAssertEqual(numbers[0], lat, accuracy: 0.0001)
            XCTAssertEqual(numbers[1], lon, accuracy: 0.0001)
            try await eventually("the height") { try await altitude(screen)?.hasSuffix(" m") == true }
            let height = try await Int(altitude(screen)!.filter(\.isNumber))!
            print("HEIGHT", place, height)
            XCTAssertTrue(heights.contains(height), "\(height)")
        }
    }

    /// Brings a position under the crosshair, to within a metre, and the map to zoom 17. From the first view.
    private func goTo(_ lat: Double, _ lon: Double, on screen: PageScreen) async throws {
        func point(_ lat: Double, _ lon: Double) -> (x: Double, y: Double) {
            let world = 512.0 * 1024
            return ((lon + 180) / 360 * world, (1 - asinh(tan(lat * .pi / 180)) / .pi) / 2 * world)
        }
        func drag(_ x: Double, _ y: Double) async throws {
            let script = """
                const map = document.querySelector('.map');
                const send = (type, dx, dy) => map.dispatchEvent(new PointerEvent(type,
                  { pointerId: 100, pointerType: 'touch', clientX: 200 - dx, clientY: 400 - dy }));
                send('pointerdown', 0, 0);
                send('pointermove', x, y);
                await new Promise((resolve) => setTimeout(resolve, 200));
                send('pointerup', x, y);
                """
            _ = try await screen.webView.callAsyncJavaScript(script, arguments: ["x": x, "y": y], contentWorld: .page)
        }
        let (from, to) = (point(46.8182, 8.2275), point(lat, lon))
        let (x, y) = (to.x - from.x, to.y - from.y)
        try await drag(x.rounded(), y.rounded())
        for _ in 0..<7 {
            _ = try await screen.webView.callAsyncJavaScript(
                "document.querySelector('.map').dispatchEvent(new KeyboardEvent('keydown', { key: '+' }))", contentWorld: .page)
        }
        try await Task.sleep(for: .seconds(1))
        try await drag(((x - x.rounded()) * 128).rounded(), ((y - y.rounded()) * 128).rounded())
        try await Task.sleep(for: .seconds(1))
    }

    /// E01-REQ-19
    func testATileThatIsNotPublishedIsTheOpenSea() async throws {
        let screen = try await screen(rule: .init(path: "webp$", status: 404))
        try await eventually("the sea") { try await altitude(screen) == "Altitude 0 m" }
    }

    /// E01-REQ-18, NETW-8
    func testAFailedTileMakesTheHeightUnknownAndIsNotAskedForAgain() async throws {
        let screen = try await screen(rule: .init(path: "webp$", status: 500))
        try await eventually("the failure") { try await altitude(screen) == "Altitude unknown" }
        try await Task.sleep(for: .seconds(5))
        let log = try await TileServer.elevationLog()
        XCTAssertEqual(log.count, 1)
    }

    /// E01-REQ-21, VIEW-2: the system gets the address, and the app stays as it was.
    func testALinkOpensInThePhonesBrowser() async throws {
        let screen = try await screen()
        var opened: [String] = []
        let open = screen.openLink
        screen.openLink = { opened.append($0.absoluteString) }
        defer { screen.openLink = open }
        _ = try await screen.webView.callAsyncJavaScript("document.querySelector('.information').click()", contentWorld: .page)
        try await Task.sleep(for: .milliseconds(500))
        for i in 0..<4 {
            _ = try await screen.webView.callAsyncJavaScript(
                "document.querySelectorAll('.card a')[\(i)].click()", contentWorld: .page)
            try await eventually("link \(i)") { opened.count == i + 1 }
        }
        XCTAssertEqual(
            opened,
            [
                "https://www.openstreetmap.org/copyright", "https://opentopomap.org/",
                "https://creativecommons.org/licenses/by-sa/3.0/", "https://mapterhorn.com/attribution/",
            ])
        XCTAssertEqual(screen.webView.url, PageAddress.page)
        let card = try await screen.webView.evaluateJavaScript("document.querySelector('.card') !== null") as? Bool
        XCTAssertEqual(card, true)
    }

    /// E01-REQ-01, E01-REQ-13, E01-REQ-35
    func testTheMapGetsItsTilesThroughTheShell() async throws {
        let screen = try await screen()
        try await eventually("tiles of zoom 11") {
            try await TileServer.log().filter { $0.path.hasPrefix("/11/") && $0.status == 200 }.count >= 6
        }
        try await eventually("an elevation tile") { try await !TileServer.elevationLog().isEmpty }
        for entry in try await TileServer.everything() {
            XCTAssertEqual(entry.userAgent, "Sunshine/\(version) (iOS; com.sunshine.app)")
        }
        let text = try await coordinates(screen)
        XCTAssertEqual(text, "46.8182° N, 8.2275° E")
        let agent = try await screen.webView.evaluateJavaScript("navigator.userAgent") as? String
        print("WEB VIEW", agent ?? "", UIDevice.current.systemVersion)
    }

    /// AD-4: the page itself reaches no server.
    func testThePageCannotAskAServer() async throws {
        let screen = try await screen()
        try await eventually("the map") { try await !TileServer.log().isEmpty }
        let result = try await screen.webView.callAsyncJavaScript(
            "return await fetch('http://127.0.0.1:8123/10/1/1.png').then(() => 'reached', () => 'refused')",
            contentWorld: .page)
        XCTAssertEqual(result as? String, "refused")
        let log = try await TileServer.log()
        XCTAssertFalse(log.contains { $0.path == "/10/1/1.png" })
    }

    /// E01-REQ-09, and E01-REQ-01 at the last zoom. WebKit clicks on the control when VoiceOver activates it.
    func testTheZoomControlsZoom() async throws {
        let screen = try await screen()
        func zoomOfTheLastTile() async throws -> String? { try await TileServer.log().last?.path.split(separator: "/").first.map(String.init) }
        for (control, zoom) in [("Zoom out", "10")] + Array(repeating: ("Zoom in", nil), count: 7) + [("Zoom in", "17")] {
            _ = try await screen.webView.callAsyncJavaScript(
                "[...document.querySelectorAll('button')].find((button) => button.textContent === name).click()",
                arguments: ["name": control], contentWorld: .page)
            try await Task.sleep(for: .seconds(1))
            if let zoom { try await eventually("tiles of zoom \(zoom)") { try await zoomOfTheLastTile() == zoom } }
        }
    }

    /// E01-REQ-11
    func testTheLongestPauseIsShown() async throws {
        let screen = try await screen()
        try await eventually("the map") { try await !TileServer.log().isEmpty }
        try await Task.sleep(for: .seconds(3))
        func run(_ script: String) async throws -> Any? {
            try await screen.webView.callAsyncJavaScript(script, contentWorld: .page)
        }
        func longestPause() async throws -> Int {
            let text = try await run("return document.querySelector('.pause').innerText") as! String
            return Int(text.filter(\.isNumber))!
        }
        _ = try await run("document.querySelector('.pause').click()")
        try await Task.sleep(for: .milliseconds(500))
        let quiet = try await longestPause()
        _ = try await run("const end = performance.now() + 900; while (performance.now() < end);")
        try await Task.sleep(for: .milliseconds(500))
        let pause = try await longestPause()
        print("PAUSE", quiet, pause)
        XCTAssertLessThan(quiet, 500)
        XCTAssertTrue((890..<1500).contains(pause), "\(pause)")
    }

    /// E01-REQ-26, NETW-8
    func testATileThatFailsIsAskedForAgainEverLater() async throws {
        _ = try await screen(rule: .init(path: "^/11/1070/721", status: 500))
        func failing() async throws -> [TileServer.Entry] {
            try await TileServer.log().filter { $0.path == "/11/1070/721.png" }
        }
        try await eventually("four requests") { try await failing().count == 4 }
        let starts = try await failing().map(\.start)
        let waits = zip(starts, starts.dropFirst()).map { $1 - $0 }
        print("WAITS", waits)
        // A slow Mac can only make them longer.
        for (wait, least) in zip(waits, [1000.0, 2000, 4000]) { XCTAssertGreaterThanOrEqual(wait, least) }
    }

    private func notice(_ screen: PageScreen) async throws -> String? {
        try await screen.webView.evaluateJavaScript("document.querySelector('.notice')?.textContent ?? null") as? String
    }

    private func cardIsOpen(_ screen: PageScreen) async throws -> Bool {
        try await screen.webView.evaluateJavaScript("document.querySelector('.card') !== null") as! Bool
    }

    /// Moves the map by so many pt, to the north and to the west.
    private func move(_ x: Int, _ y: Int, on screen: PageScreen) async throws {
        try await run(
            """
            const map = document.querySelector('.map');
            const send = (type, x, y) => map.dispatchEvent(new PointerEvent(type,
              { pointerId: 100, pointerType: 'touch', clientX: 200 + x, clientY: 400 + y }));
            send('pointerdown', 0, 0);
            send('pointermove', \(x), \(y));
            await new Promise((resolve) => setTimeout(resolve, 200));
            send('pointerup', \(x), \(y));
            """, on: screen)
        try await Task.sleep(for: .seconds(1))
    }

    /// E01-REQ-22 to E01-REQ-25
    func testWithoutNetworkAnAreaSeenBeforeIsThereAndTheRestComesWithTheNetwork() async throws {
        // The time of these tiles has run out when they arrive.
        let screen = try await screen(rule: .init(headers: ["Cache-Control": "max-age=0"]))
        defer { screen.internet.set(true) }
        try await eventually("the height") { try await altitude(screen) == "Altitude 1446 m" }
        // Only a tile that has arrived is there without network.
        try await TileServer.mapTilesArrive()
        let before = try await notice(screen)
        XCTAssertNil(before)

        screen.internet.set(false)
        try await eventually("the notice") { try await notice(screen) == "You are offline. Map tiles may be missing." }
        try await TileServer.reset()
        try await reopen(screen, isLaunch: true, at: "46.8182° N, 8.2275° E")
        try await eventually("the height without network") { try await altitude(screen) == "Altitude 1446 m" }
        let offline = try await notice(screen)
        XCTAssertEqual(offline, "You are offline. Map tiles may be missing.")
        let requests = try await TileServer.everything().map(\.path)
        XCTAssertEqual(requests, [])

        // A view that was never there. The tests' server can still be reached, and plays the missing network.
        try await TileServer.setRule(.init(status: 500))
        for _ in 0..<3 { try await move(0, 600, on: screen) }
        try await eventually("the unknown height") { try await altitude(screen) == "Altitude unknown" }
        // The repeats are far apart by now.
        try await Task.sleep(for: .seconds(8))
        try await TileServer.reset()
        screen.internet.set(true)
        let start = ContinuousClock.now
        try await eventually("the end of the notice") { try await notice(screen) == nil }
        try await eventually("the height") { try await altitude(screen)?.hasSuffix(" m") == true }
        try await eventually("the map") { try await !TileServer.log().isEmpty }
        XCTAssertLessThan(ContinuousClock.now - start, .seconds(5))
        let elevation = try await TileServer.elevationLog()
        XCTAssertEqual(elevation.count, 1)
    }

    /// E01-REQ-28, E01-REQ-29: a return restores the view and the card, a launch the view alone.
    func testAReturnRestoresTheCardAndALaunchClosesIt() async throws {
        let screen = try await screen()
        try await move(-100, 0, on: screen)
        try await run("document.querySelector('.information').click()", on: screen)
        try await Task.sleep(for: .milliseconds(500))
        let view = try await coordinates(screen)
        XCTAssertNotEqual(view, "46.8182° N, 8.2275° E")

        try await reopen(screen, isLaunch: false, at: view)
        let afterReturn = try await cardIsOpen(screen)
        XCTAssertTrue(afterReturn)

        // The iPhone ends the page alone when it needs the memory.
        try await run("window.before = 'the last page'", on: screen)
        screen.webView.perform(NSSelectorFromString("_killWebContentProcess"))
        try await eventually("the view after the end of the page") { try await newCoordinates(screen) == view }
        let afterEnd = try await cardIsOpen(screen)
        XCTAssertTrue(afterEnd)

        try await reopen(screen, isLaunch: true, at: view)
        try await Task.sleep(for: .milliseconds(500))
        let afterLaunch = try await cardIsOpen(screen)
        XCTAssertFalse(afterLaunch)
    }

    private var version: String {
        Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as! String
    }
}
