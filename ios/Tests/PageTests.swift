import WebKit
import XCTest

@testable import Sunshine

/// The page inside the shell's web view.
@MainActor
final class PageTests: XCTestCase {
    private let scheduler = MadeUpScheduler()

    override func tearDown() async throws {
        unsetenv("TZ")
        NSTimeZone.resetSystemTimeZone()
    }

    /// The app's own screen as after a fresh install, with this page loaded anew. `rule` is for the tile server, `kept`
    /// is what an earlier start has left.
    private func screen(
        showing address: URL = PageAddress.page, rule: TileServer.Rule? = nil, kept: [Kept: String] = [:]
    ) async throws -> PageScreen {
        let screen = try await emptyScreen()
        screen.ends = PageEnds()
        screen.address.services = Services(
            in: .temporaryDirectory.appending(path: UUID().uuidString), internet: screen.internet, scheduler: scheduler)
        for one in Kept.allCases { one.text = kept[one] }
        // Most tests begin after the hint of the first start.
        if kept[.settings] == nil { Kept.settings.text = known() }
        try await TileServer.reset()
        if let rule { try await TileServer.setRule(rule) }
        screen.open(address, isLaunch: true)
        try await eventually("the page") { screen.webView.url == address && !screen.webView.isLoading }
        // The iPhone may say so before the page has drawn anything.
        if address == PageAddress.page { try await eventually("the first view") { try await coordinates(screen) != nil } }
        return screen
    }

    /// Settings of a user who has seen the hint.
    private func known(_ settings: String = "") -> String {
        "{\"hintDismissed\":true\(settings.isEmpty ? "" : ",")\(settings)}"
    }

    /// Opens the page of the app again, and waits until it shows this view.
    private func reopen(_ screen: PageScreen, isLaunch: Bool, at view: String?) async throws {
        try await run("window.before = 'the last page'", on: screen)
        screen.open(isLaunch: isLaunch)
        try await eventually("the view") { try await newCoordinates(screen) == view }
    }

    /// The coordinates, as soon as the page is another one than the last. While it is being replaced, it says nothing.
    private func newCoordinates(_ screen: PageScreen) async throws -> String? {
        let script = "window.before === undefined ? document.querySelector('.coordinates')?.textContent ?? null : null"
        return try? await screen.webView.evaluateJavaScript(script) as? String
    }

    @discardableResult
    private func run(_ script: String, on screen: PageScreen) async throws -> Any? {
        try await screen.webView.callAsyncJavaScript(script, contentWorld: .page)
    }

    private func coordinates(_ screen: PageScreen) async throws -> String? {
        try await screen.webView.evaluateJavaScript("document.querySelector('.coordinates')?.textContent ?? null") as? String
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
        let results = try await results(of: "cases.html")
        print("CASES", results.count, "run,", results.values.filter { $0 == "pass" }.count, "pass")
        XCTAssertEqual(results.count, 98)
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

    /// E01-REQ-19, E08-REQ-04
    func testATileThatIsNotPublishedIsTheOpenSea() async throws {
        let screen = try await screen(rule: .init(path: "webp$", status: 404))
        try await eventually("the sea") { try await altitude(screen) == "Altitude 0 m" }
        let slope = try await screen.webView.evaluateJavaScript("document.querySelector('.slope').textContent") as? String
        XCTAssertEqual(slope, "Slope 0°")
    }

    /// E01-REQ-18, NETW-8
    func testAFailedTileMakesTheHeightUnknownAndIsNotAskedForAgain() async throws {
        let screen = try await screen(rule: .init(path: "webp$", status: 500))
        try await eventually("the failure") { try await altitude(screen) == "Altitude unknown" }
        try await Task.sleep(for: .seconds(5))
        // The horizon needs this tile, too.
        let log = try await TileServer.elevationLog().map(\.path)
        XCTAssertEqual(log.filter { $0 == log[0] }.count, 1)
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
        // E02-REQ-17
        try await run("document.querySelector('a[href*=LICENSE]').click()", on: screen)
        try await eventually("the licence") { opened.last == "https://www.apache.org/licenses/LICENSE-2.0" }
        XCTAssertEqual(screen.webView.url, PageAddress.page)
        let card = try await screen.webView.evaluateJavaScript("document.querySelector('.card') !== null") as? Bool
        XCTAssertEqual(card, true)
    }

    /// VIEW-2, NETW-1: whatever sends the web view elsewhere, the page stays.
    func testNothingButThePageOpensInTheApp() async throws {
        let screen = try await screen()
        var opened: [String] = []
        let open = screen.openLink
        screen.openLink = { opened.append($0.absoluteString) }
        defer { screen.openLink = open }
        try await run("window.before = 'the same page'", on: screen)
        try await run("location.href = 'http://127.0.0.1:8123/11/1/1.png'", on: screen)
        try await Task.sleep(for: .seconds(1))
        XCTAssertEqual(opened, [], "Nobody has touched a link")
        let click = """
            const link = document.createElement('a');
            link.href = 'http://127.0.0.1:8123/11/2/1.png';
            document.body.append(link);
            link.click();
            """
        try await run(click, on: screen)
        try await eventually("the link") { opened == ["http://127.0.0.1:8123/11/2/1.png"] }
        try await Task.sleep(for: .seconds(1))
        let page = try await run("return window.before", on: screen) as? String
        XCTAssertEqual(page, "the same page")
        XCTAssertEqual(screen.webView.url, PageAddress.page)
        let asked = try await TileServer.log().map(\.path)
        XCTAssertFalse(asked.contains { ["/11/1/1.png", "/11/2/1.png"].contains($0) })
    }

    /// E01-REQ-01, E01-REQ-13, E01-REQ-35
    func testTheMapGetsItsTilesThroughTheShell() async throws {
        let screen = try await screen()
        try await eventually("tiles of zoom 11") {
            try await TileServer.log().filter { $0.path.hasPrefix("/11/") && $0.status == 200 }.count >= 6
        }
        try await eventually("an elevation tile") { try await !TileServer.elevationLog().isEmpty }
        for entry in try await TileServer.everything() {
            XCTAssertEqual(entry.userAgent, "Sunshine/\(version) (iOS; com.sunshine.app; sunshine@pestalozzi.dev)")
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
        let screen = try await screen(kept: [.settings: known(#""timings":true"#)])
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

    /// The tiles of the height, as the debug box counts them. Those of the horizon stand beside them.
    private func assertCounts(network: Int, storage: Int, on screen: PageScreen, line: UInt = #line) async throws {
        let script = "[...document.querySelectorAll('.debug .under')].map((line) => line.innerText.trim().split(/\\s+/).slice(0, 2).join(' '))"
        let lines = try await screen.webView.evaluateJavaScript(script) as? [String]
        XCTAssertEqual(lines.map { Array($0.prefix(2)) }, ["network \(network)", "storage \(storage)"], line: line)
    }

    /// Waits until the panel has its answer, and with it every tile of the place.
    private func sunIsThere(_ screen: PageScreen) async throws {
        try await eventually("the sun of the place") { try await !text(".answer p", on: screen).isEmpty }
    }

    private func text(_ selector: String, on screen: PageScreen) async throws -> String {
        try await screen.webView.evaluateJavaScript("document.querySelector('\(selector)')?.textContent ?? ''") as? String ?? ""
    }

    /// E02-REQ-19, E02-REQ-20, E02-REQ-24
    func testClearedTilesComeFromTheNetworkAgain() async throws {
        let screen = try await screen(kept: [.settings: known(#""tiles":true,"browsedTilesLimit":"256 MiB""#)])
        func theHeight() async throws { try await eventually("the height") { try await altitude(screen) == "Altitude 1446 m" } }
        try await theHeight()
        // Only a tile that has arrived is kept.
        try await TileServer.mapTilesArrive()
        try await sunIsThere(screen)
        try await assertCounts(network: 1, storage: 0, on: screen)
        XCTAssertEqual(Kept.tilesLimitBytes, 256 << 20)
        try await reopen(screen, isLaunch: true, at: "46.8182° N, 8.2275° E")
        try await theHeight()
        try await assertCounts(network: 0, storage: 1, on: screen)
        // The horizon would ask for the tiles that it still needs when they are cleared.
        try await sunIsThere(screen)

        try await TileServer.reset()
        try await tap(".open-settings", on: screen)
        try await tap(".action button", on: screen)
        try await eventually("the message") {
            try await run("return document.querySelector('.action small').textContent", on: screen) as? String == "Browsed tiles cleared"
        }
        try await tap(".page:not([inert]) .back", on: screen)
        try await theHeight()
        try await assertCounts(network: 0, storage: 1, on: screen)
        let requests = try await TileServer.everything().map(\.path)
        XCTAssertEqual(requests, [])
        try await reopen(screen, isLaunch: true, at: "46.8182° N, 8.2275° E")
        try await theHeight()
        try await assertCounts(network: 1, storage: 0, on: screen)
    }

    /// E09-REQ-16, REG-1, REG-7: what the page asks for, whatever it shows.
    func testATileOfSwisstopoComesFromTheNetworkAndThenFromTheStorage() async throws {
        let screen = try await screen()
        defer { screen.internet.set(true) }
        let types = ["winter": "jpeg", "routes": "png"]
        func answer(_ way: String, _ kind: String) async throws -> [String] {
            let script = """
                const { status, headers } = await fetch(path);
                return [String(status), headers.get('Content-Type'), headers.get('Sunshine-From') ?? ''];
                """
            let path = "\(way)/\(kind)/12/2138/1446"
            return try await screen.webView.callAsyncJavaScript(script, arguments: ["path": path], contentWorld: .page) as! [String]
        }
        func bytes() async throws -> [Int] {
            try await run("const { winter, routes } = window.sunshineRegions.bytes; return [winter, routes]", on: screen) as! [Int]
        }
        let none = try await bytes()
        XCTAssertEqual(none, [0, 0])
        for (kind, type) in types {
            let before = try await answer("stored", kind)
            XCTAssertEqual(before[0], "503")
            let first = try await answer("tiles", kind)
            XCTAssertEqual(first, ["200", "image/\(type)", "network"])
        }
        try await eventually("their bytes") { try await bytes().allSatisfy { $0 > 0 } }
        screen.internet.set(false)
        for (kind, type) in types {
            for way in ["tiles", "stored"] {
                let offline = try await answer(way, kind)
                XCTAssertEqual(offline, ["200", "image/\(type)", "storage"])
            }
        }
        let asked = try await TileServer.swisstopoLog().map(\.path)
        XCTAssertEqual(asked.sorted(), ["/12/2138/1446.jpeg", "/routes/12/2138/1446.png"])
        try await run("webkit.messageHandlers.sunshineClearTiles.postMessage('')", on: screen)
        try await eventually("no bytes") { try await bytes() == [0, 0] }
        for kind in types.keys {
            let cleared = try await answer("stored", kind)
            XCTAssertEqual(cleared[0], "503")
        }
    }

    /// STATE-2: what the gate says reaches the page.
    func testTheAppSaysWhenItsLimitsSlowItDown() async throws {
        let screen = try await screen()
        let gate = screen.address.services.swisstopo
        let message = URLRequest(url: TileSource.winter.address(of: TileId(z: 12, x: 2138, y: 1446)))
        let count = Server.swisstopo.limits.rate!.count
        var answers = 0
        // All within the minute of the rate.
        for _ in 0..<count { Gate.Request(at: gate).send(message) { _ in answers += 1 } }
        try await eventually("the answers", within: 40) { answers == count }
        func notice() async throws -> String? {
            try await screen.webView.evaluateJavaScript("document.querySelector('.notice')?.textContent ?? null") as? String
        }
        let before = try await notice()
        XCTAssertNil(before)
        let held = Gate.Request(at: gate)
        held.send(message) { _ in }
        try await eventually("the notice", within: 10) { try await notice() == "Loading slowed to spare the free map servers." }
        held.drop()
        try await eventually("its end", within: 5) { try await notice() == nil }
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
        let screen = try await screen(rule: .init(headers: ["Cache-Control": "max-age=0"]), kept: [.settings: known(#""tiles":true"#)])
        defer { screen.internet.set(true) }
        try await eventually("the height") { try await altitude(screen) == "Altitude 1446 m" }
        // Only a tile that has arrived is there without network.
        try await TileServer.mapTilesArrive()
        try await sunIsThere(screen)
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
        try await assertCounts(network: 0, storage: 1, on: screen)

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
        try await sunIsThere(screen)
        let elevation = try await TileServer.elevationLog().map(\.path)
        XCTAssertEqual(Set(elevation).count, elevation.count, "each tile once")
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

    /// AD-11: a page that iOS ends again and again goes on without the overlay, also after the next start.
    func testTheThirdEndOfThePageWithinAMinuteSwitchesTheOverlayOff() async throws {
        let view = "46.8182° N, 8.2275° E"
        let screen = try await screen(kept: [.settings: known(#""overlay":true"#)])
        for expected in ["true", "true", "false"] {
            try await run("window.before = 'the last page'", on: screen)
            screen.webView.perform(NSSelectorFromString("_killWebContentProcess"))
            try await eventually("the view after the end of the page") { try await newCoordinates(screen) == view }
            try await eventually("the switch") { try await overlaySwitch(screen) == expected }
        }
        try await reopen(screen, isLaunch: true, at: view)
        try await eventually("the switch after a start") { try await overlaySwitch(screen) == "false" }
    }

    private func overlaySwitch(_ screen: PageScreen) async throws -> String? {
        try await run("return document.querySelector('.overlay-switch')?.ariaChecked", on: screen) as? String
    }

    /// E01-REQ-18: what fails in the background is no failure for the page, and comes after the return without a touch.
    func testTheHeightComesAfterAReturn() async throws {
        let screen = try await screen(rule: .init(path: "webp$", delay: -1))
        try await eventually("the first request") { try await !TileServer.elevationLog().isEmpty }
        screen.goAway()
        try await TileServer.setRule(.init())
        try await eventually("its end") { try await TileServer.elevationLog()[0].end != nil }
        try await Task.sleep(for: .seconds(1))
        let meanwhile = try await altitude(screen)
        XCTAssertNotEqual(meanwhile, "Altitude unknown")
        screen.comeBack()
        try await eventually("the height") { try await altitude(screen) == "Altitude 1446 m" }
    }

    private func tap(_ selector: String, on screen: PageScreen) async throws {
        try await run("document.querySelector('\(selector)').click()", on: screen)
        // The page tells the shell where back leads, and whether the screen stays on.
        try await Task.sleep(for: .milliseconds(500))
    }

    /// The title of the dialog or the page that the user sees, or `Map`.
    private func front(_ screen: PageScreen) async throws -> String? {
        let script = """
            (document.querySelector('dialog h2') ?? document.querySelector('.page:not([inert]) h1'))?.textContent
              ?? document.querySelector('.page:not([inert])')?.ariaLabel ?? 'Map'
            """
        return try? await screen.webView.evaluateJavaScript(script) as? String
    }

    /// The Alps overview in the Swiss grid.
    private let swissGrid = "2'660'201, 1'185'530"

    /// E02-REQ-05, E02-REQ-14, E02-REQ-15
    func testAReturnRestoresTheDialogAndALaunchOnlyTheSettings() async throws {
        let screen = try await screen()
        try await tap(".open-settings", on: screen)
        try await tap("[data-opens=coordinates]", on: screen)
        try await tap("dialog .row:nth-child(3)", on: screen)
        try await eventually("the Swiss grid") { try await coordinates(screen) == swissGrid }
        try await tap("[data-opens=startAt]", on: screen)

        try await reopen(screen, isLaunch: false, at: swissGrid)
        try await eventually("the dialog") { try await front(screen) == "Start at" }
        try await run("window.dispatchEvent(new Event('sunshineback'))", on: screen)
        try await eventually("the settings") { try await front(screen) == "Settings" }

        // The iPhone ends the page alone when it needs the memory.
        try await run("window.before = 'the last page'", on: screen)
        screen.webView.perform(NSSelectorFromString("_killWebContentProcess"))
        try await eventually("the view after the end of the page") { try await newCoordinates(screen) == swissGrid }
        try await eventually("the settings after the end of the page") { try await front(screen) == "Settings" }

        try await reopen(screen, isLaunch: true, at: swissGrid)
        try await Task.sleep(for: .milliseconds(500))
        let title = try await front(screen)
        XCTAssertEqual(title, "Map")
    }

    private func titles(_ screen: PageScreen) async throws -> [String] {
        let script = "return [...document.querySelectorAll('.search .row > span')].map((row) => row.firstChild.textContent)"
        return try await run(script, on: screen) as! [String]
    }

    private func type(_ words: String, on screen: PageScreen) async throws {
        let script = """
            const field = document.querySelector('.search input');
            field.value = words;
            field.dispatchEvent(new InputEvent('input', { bubbles: true }));
            """
        _ = try await screen.webView.callAsyncJavaScript(script, arguments: ["words": words], contentWorld: .page)
    }

    private func status(_ screen: PageScreen) async throws -> String { try await text(".search [role=status]", on: screen) }

    /// E05-REQ-07, E05-REQ-10, E05-REQ-11, E05-REQ-24, E05-REQ-27, E05-REQ-28, E05-REQ-30, E05-REQ-33, E05-REQ-34
    func testWhatWasFoundIsThereAfterARestartAndWithoutANetwork() async throws {
        let screen = try await screen(kept: [.state: #"{"view":{"lat":46.58,"lon":7.964,"zoom":14}}"#])
        defer { screen.internet.set(true) }
        let lake = "46.4985° N, 7.7268° E"
        try await tap(".open-search", on: screen)
        try await type("oeschinensee", on: screen)
        try await eventually("the place") { try await titles(screen).first == "Oeschinensee" }
        let questions = try await TileServer.searchLog()
        XCTAssertEqual(questions, ["q=oeschinensee&lat=46.6&lon=8.0&limit=10&lang=default"])
        try await tap(".search .row", on: screen)
        try await eventually("the map at the place") { try await coordinates(screen) == lake }
        try await tap(".open-search", on: screen)
        try await type("lobhorn", on: screen)
        try await eventually("no place") { try await status(screen) == "No places found" }
        try await tap(".search .back", on: screen)

        // A return shows the search, empty.
        try await tap(".open-search", on: screen)
        try await reopen(screen, isLaunch: false, at: lake)
        try await eventually("the search after a return") { try await front(screen) != "Map" }
        let field = try await run("return document.querySelector('.search input').value", on: screen) as? String
        XCTAssertEqual(field, "")
        try await reopen(screen, isLaunch: true, at: lake)
        try await tap(".open-search", on: screen)
        try await eventually("the recent entries") { try await titles(screen) == ["lobhorn", "Oeschinensee"] }

        screen.internet.set(false)
        try await TileServer.reset()
        try await type("oe", on: screen)
        try await eventually("the saved place") { try await titles(screen).first == "Oeschinensee" }
        let offline = try await status(screen)
        // The count is for a screen reader alone.
        let count = try await titles(screen).count
        XCTAssertEqual(offline, "Offline · showing saved places" + (count == 1 ? "1 place found" : "\(count) places found"))
        let sent = try await TileServer.searchLog()
        XCTAssertEqual(sent, [])
        screen.internet.set(true)
        try await tap(".search .back", on: screen)

        try await tap(".open-settings", on: screen)
        let clear = "[...document.querySelectorAll('.action')].find((row) => row.textContent.startsWith('Clear saved places'))"
        try await run("\(clear).querySelector('button').click()", on: screen)
        try await eventually("the message") {
            try await run("return \(clear).querySelector('small').textContent", on: screen) as? String == "Saved places cleared"
        }
        try await reopen(screen, isLaunch: true, at: lake)
        try await tap(".open-search", on: screen)
        let recent = try await titles(screen)
        XCTAssertEqual(recent, [])
    }

    /// E07-REQ-06 to E07-REQ-08, E07-REQ-11, E07-REQ-14, E07-REQ-15, E07-REQ-20, E07-REQ-24, E07-REQ-28, E07-REQ-34
    func testADownloadedAreaIsThereWithoutANetwork() async throws {
        let here = "46.6863° N, 7.8632° E"
        let view = #"{"view":{"lat":46.6863,"lon":7.8632,"zoom":15}}"#
        let screen = try await screen(kept: [.state: view, .settings: known(#""tiles":true"#)])
        defer { screen.internet.set(true) }
        try await TileServer.mapTilesArrive()
        try await sunIsThere(screen)
        let height = try await altitude(screen)
        try await tap(".open-settings", on: screen)
        try await tap("[data-opens=offlineMaps]", on: screen)
        try await tap(".primary", on: screen)
        try await eventually("a part of it") { try await percent(screen) >= 10 }

        try await tap("[aria-label=\"Rename region\"]", on: screen)
        let rename = """
            const input = document.querySelector('dialog input');
            input.value = 'Harder';
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.form.requestSubmit();
            """
        try await run(rename, on: screen)
        try await eventually("the new name") { try await text(".region button", on: screen).hasPrefix("Harder") }

        // iOS gives no time in the background.
        screen.goAway()
        try await eventually("the pause") { try await region(screen) == "Paused · open Sunshine to continue" }
        try await Task.sleep(for: .seconds(1))
        let before = try await TileServer.everything().count
        try await Task.sleep(for: .seconds(2))
        let after = try await TileServer.everything().count
        XCTAssertEqual(after, before)
        screen.comeBack()
        try await eventually("the end", within: 240) { try await region(screen).contains(" MiB") }

        // Nothing but the region is left.
        try await run("webkit.messageHandlers.sunshineClearTiles.postMessage('')", on: screen)
        try await Task.sleep(for: .seconds(2))
        screen.internet.set(false)
        try await TileServer.reset()
        try await reopen(screen, isLaunch: true, at: here)
        try await sunIsThere(screen)
        let offline = try await altitude(screen)
        XCTAssertEqual(offline, height)
        let requests = try await TileServer.everything().map(\.path)
        XCTAssertEqual(requests, [])

        try await tap(".open-settings", on: screen)
        try await tap("[data-opens=offlineMaps]", on: screen)
        let kept = try await text(".region button", on: screen)
        XCTAssertTrue(kept.hasPrefix("Harder"))
        try await tap("[aria-label=\"Delete region\"]", on: screen)
        try await tap("dialog .destructive", on: screen)
        try await eventually("an empty list") { try await text(".none", on: screen) == "No offline regions yet" }
    }

    /// What the page says of the only region.
    private func region(_ screen: PageScreen) async throws -> String { try await text(".region small", on: screen) }

    private func percent(_ screen: PageScreen) async throws -> Int {
        try await region(screen).firstMatch(of: /^Downloading (\d+) %$/).flatMap { Int($0.1) } ?? -1
    }

    /// E02-REQ-12
    func testTheScreenStaysOnWhileTheMapIsInFront() async throws {
        let screen = try await screen()
        func isOn() -> Bool { UIApplication.shared.isIdleTimerDisabled }
        XCTAssertFalse(isOn())
        try await tap(".open-settings", on: screen)
        try await tap(".page [role=switch]", on: screen)
        XCTAssertFalse(isOn(), "behind the page")
        try await tap(".page:not([inert]) .back", on: screen)
        XCTAssertTrue(isOn(), "on the map")
        try await reopen(screen, isLaunch: true, at: "46.8182° N, 8.2275° E")
        try await eventually("the setting after a restart") { isOn() }
        try await tap(".open-settings", on: screen)
        XCTAssertFalse(isOn(), "behind the page again")
        try await tap(".page [role=switch]", on: screen)
        try await tap(".page:not([inert]) .back", on: screen)
        XCTAssertFalse(isOn(), "switched off")
    }

    /// E02-REQ-15, E02-REQ-16: what version 0.5.0 has kept, and what is damaged.
    func testWhatIsKeptFromBeforeIsUsedAsFarAsItIsRight() async throws {
        let old = #"{"view":{"lat":46.7,"lon":8.3,"zoom":12},"informationOpen":true}"#
        let updated = try await screen(kept: [.state: old])
        let view = try await coordinates(updated)
        XCTAssertEqual(view, "46.7000° N, 8.3000° E")
        let settings = #"{"coordinates":"Swiss grid LV95","keepScreenOn":"yes","startAt":"My \"location\""}"#
        let partly = try await screen(kept: [.settings: settings])
        let place = try await coordinates(partly)
        XCTAssertEqual(place, swissGrid)
        XCTAssertFalse(UIApplication.shared.isIdleTimerDisabled)
        let damaged = try await screen(kept: [.settings: #"nonsense \ " '"#])
        let start = try await coordinates(damaged)
        XCTAssertEqual(start, "46.8182° N, 8.2275° E")
    }

    /// E02-REQ-27, E05-REQ-37, INV-6: with the iPhone's largest text everything can be brought into view, in full.
    func testNothingIsCutOffWithTheLargestText() async throws {
        let screen = try await screen()
        screen.traitOverrides.preferredContentSizeCategory = .accessibilityExtraExtraExtraLarge
        defer { screen.traitOverrides.remove(UITraitPreferredContentSizeCategory.self) }
        try await eventually("the larger text") {
            try await run("return parseFloat(getComputedStyle(document.documentElement).fontSize) > 40", on: screen) as? Bool == true
        }
        func cutOff() async throws -> String {
            try await run(
                """
                const parts = document.querySelectorAll('.page:not([inert]) :is(button, a, p, h1, h2), dialog :is(button, h2)');
                return [...parts].filter((part) => {
                  if (!part.checkVisibility()) return false;
                  part.scrollIntoView({ block: 'center' });
                  const { left, right, top, bottom, height } = part.getBoundingClientRect();
                  const isInside = left >= 0 && right <= innerWidth && (height > innerHeight / 2 || (top >= 0 && bottom <= innerHeight));
                  return !isInside || (part.scrollWidth > part.clientWidth + 1 && getComputedStyle(part).display !== 'inline');
                }).map((part) => part.textContent).join();
                """, on: screen) as! String
        }
        try await tap(".open-settings", on: screen)
        let inSettings = try await cutOff()
        XCTAssertEqual(inSettings, "")
        try await tap("[data-opens=coordinates]", on: screen)
        let inDialog = try await cutOff()
        XCTAssertEqual(inDialog, "")
        try await tap("dialog .answers button", on: screen)
        try await tap("[data-opens=sources]", on: screen)
        let inSources = try await cutOff()
        XCTAssertEqual(inSources, "")
        for _ in 0..<2 { try await tap(".page:not([inert]) .back", on: screen) }
        try await tap(".open-search", on: screen)
        try await type("lau", on: screen)
        try await eventually("the places") { try await titles(screen).first == "Lauterbrunnen" }
        let inSearch = try await cutOff()
        XCTAssertEqual(inSearch, "")
    }

    private let interlaken = "46.6863° N, 7.8632° E"

    /// The panel at `ref-60`, on a phone in Switzerland.
    private func screenAtInterlaken() async throws -> PageScreen {
        let screen = try await screen(kept: [.state: #"{"view":{"lat":46.6863,"lon":7.8632,"zoom":13}}"#])
        bring(screen, to: "Europe/Zurich")
        try await sunIsThere(screen)
        return screen
    }

    /// The phone comes to another time zone while the app is in the background.
    private func bring(_ screen: PageScreen, to zone: String) {
        setenv("TZ", zone, 1)
        let scene = screen.view.window!.windowScene!
        (scene.delegate as! SceneDelegate).sceneWillEnterForeground(scene)
        XCTAssertEqual(TimeZone.current.identifier, zone)
    }

    /// Opens a picker of the phone, `date` or `time`, and waits until it stands still.
    private func openPicker(_ kind: String, on screen: PageScreen) async throws -> PickerSheet {
        try await tap("[data-opens=\(kind)]", on: screen)
        try await eventually("the picker") { screen.presentedViewController?.isBeingPresented == false }
        let sheet = screen.presentedViewController as! UINavigationController
        return sheet.topViewController as! PickerSheet
    }

    private func press(_ button: UIBarButtonItem?, on screen: PageScreen) async throws {
        button!.primaryAction!.performWithSender(nil, target: nil)
        try await eventually("the end of the picker") { screen.presentedViewController == nil }
        try await Task.sleep(for: .milliseconds(300))
    }

    private func choose(_ kind: String, _ instant: String, on screen: PageScreen) async throws {
        let sheet = try await openPicker(kind, on: screen)
        sheet.picker.date = try Date(instant, strategy: .iso8601)
        try await press(sheet.navigationItem.rightBarButtonItem, on: screen)
    }

    /// The date and the time in the panel.
    private func selected(_ screen: PageScreen) async throws -> [String] {
        [try await text("[data-opens=date]", on: screen), try await text("[data-opens=time]", on: screen)]
    }

    /// E03-REQ-26 to E03-REQ-29, E03-REQ-31. The sheet's own buttons and its swipe are in `SunUITests`.
    func testThePhonesPickersSelectTheDateAndTheTime() async throws {
        let screen = try await screenAtInterlaken()
        let now = try await selected(screen)[1]
        try await TileServer.reset()
        let sheet = try await openPicker("date", on: screen)
        let picker = sheet.picker
        XCTAssertEqual(picker.minimumDate, try Date("2000-01-01T00:00:00Z", strategy: .iso8601))
        XCTAssertEqual(picker.maximumDate, try Date("2100-12-31T00:00:00Z", strategy: .iso8601))
        XCTAssertEqual(picker.locale?.language.languageCode, .english)
        XCTAssertEqual(picker.calendar.firstWeekday, Calendar.current.firstWeekday)
        XCTAssertTrue(sheet.view.bounds.contains(picker.frame), "\(picker.frame) in \(sheet.view.bounds)")
        picker.date = try Date("2025-12-21T00:00:00Z", strategy: .iso8601)
        try await press(sheet.navigationItem.rightBarButtonItem, on: screen)
        let afterDate = try await selected(screen)
        XCTAssertEqual(afterDate, ["Sun 21 Dec 2025", now])
        let periods = try await text(".answer p", on: screen)
        XCTAssertEqual(periods, "Sun 10:09–14:51, 15:11–15:52")

        try await choose("time", "2000-01-01T15:30:00Z", on: screen)
        let headline = try await text(".panel h2", on: screen)
        XCTAssertEqual(headline, "In the sun until 15:52")
        for (kind, other) in [("date", "2024-02-29T00:00:00Z"), ("time", "2000-01-01T03:00:00Z")] {
            let sheet = try await openPicker(kind, on: screen)
            sheet.picker.date = try Date(other, strategy: .iso8601)
            try await press(sheet.navigationItem.leftBarButtonItem, on: screen)
        }
        let unchanged = try await openPicker("time", on: screen)
        try await press(unchanged.navigationItem.rightBarButtonItem, on: screen)
        let afterCancel = try await selected(screen)
        XCTAssertEqual(afterCancel, ["Sun 21 Dec 2025", "15:30"])
        let requests = try await TileServer.elevationLog().map(\.path)
        XCTAssertEqual(requests, [], "another day needs no tile")
    }

    /// E03-REQ-33, INV-7
    func testAReturnShowsTheSelectedTimeWithoutThePicker() async throws {
        let screen = try await screenAtInterlaken()
        try await choose("date", "2025-12-21T00:00:00Z", on: screen)
        try await choose("time", "2000-01-01T15:30:00Z", on: screen)
        // The iPhone ends the page alone when it needs the memory.
        _ = try await openPicker("date", on: screen)
        try await run("window.before = 'the last page'", on: screen)
        screen.webView.perform(NSSelectorFromString("_killWebContentProcess"))
        try await eventually("the view after the end of the page") { try await newCoordinates(screen) == interlaken }
        try await sunIsThere(screen)
        XCTAssertNil(screen.presentedViewController)
        let afterEnd = try await selected(screen)
        XCTAssertEqual(afterEnd, ["Sun 21 Dec 2025", "15:30"])

        try await reopen(screen, isLaunch: true, at: interlaken)
        try await sunIsThere(screen)
        let afterLaunch = try await selected(screen)
        XCTAssertNotEqual(afterLaunch[0], "Sun 21 Dec 2025")
    }

    /// E03-REQ-07
    func testAnotherTimeZoneShowsTheSameInstant() async throws {
        let screen = try await screenAtInterlaken()
        func minutes() async throws -> Int {
            let parts = try await selected(screen)[1].prefix(5).split(separator: ":").map { Int($0)! }
            return parts[0] * 60 + parts[1]
        }
        let before = try await minutes()
        bring(screen, to: "Asia/Kolkata")
        try await Task.sleep(for: .milliseconds(500))
        let after = try await minutes()
        let offsets = ["Asia/Kolkata", "Europe/Zurich"].map { TimeZone(identifier: $0)!.secondsFromGMT() / 60 }
        XCTAssertEqual((after - before + 1440) % 1440, offsets[0] - offsets[1])
    }

    /// Whether the overlay of the selected time covers the map. While the page is being replaced, it says nothing.
    private func overlayIsThere(_ screen: PageScreen) async throws {
        let script = """
            const overlay = document.querySelector('.overlay-switch');
            return window.before === undefined && overlay?.ariaChecked === 'true' && overlay.dataset.computing === 'false';
            """
        try await eventually("the overlay") { (try? await run(script, on: screen)) as? Bool == true }
        // The sun of the switch rises.
        try await Task.sleep(for: .seconds(1))
    }

    /// The colours of the page at places that are given from the crosshair, as the screen shows them.
    private func colours(at places: [(Double, Double)], on screen: PageScreen) async throws -> [[Int]] {
        let script = """
            const { left, top, width, height } = document.querySelector('.crosshair').getBoundingClientRect();
            return [left + width / 2, top + height / 2];
            """
        let crosshair = try await run(script, on: screen) as! [Double]
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.preferredRange = .standard
        let view = screen.webView
        let picture = UIGraphicsImageRenderer(bounds: view.bounds, format: format).image { _ in
            view.drawHierarchy(in: view.bounds, afterScreenUpdates: false)
        }
        let attachment = XCTAttachment(image: picture)
        attachment.lifetime = .keepAlways
        add(attachment)
        return places.map { dx, dy in
            let (x, y) = ((crosshair[0] + dx).rounded(.down), (crosshair[1] + dy).rounded(.down))
            let pixel = picture.cgImage!.cropping(to: CGRect(x: x, y: y, width: 1, height: 1))!
            var colour = [UInt8](repeating: 0, count: 4)
            let context = CGContext(
                data: &colour, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4, space: CGColorSpace(name: CGColorSpace.sRGB)!,
                bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
            context.draw(pixel, in: CGRect(x: 0, y: 0, width: 1, height: 1))
            return colour.prefix(3).map(Int.init)
        }
    }

    /// E04-REQ-01, E04-REQ-03, E04-REQ-05, E04-REQ-08, on `ref-58-overlay`, with the places of Android's `OverlayTest`
    func testTheShadeLiesOnTheMapAndTheSwitchStaysAsItWasLeft() async throws {
        let screen = try await screen(kept: [.state: #"{"view":{"lat":46.6863,"lon":7.8632,"zoom":12}}"#])
        bring(screen, to: "Europe/Zurich")
        try await sunIsThere(screen)
        try await choose("date", "2025-12-21T00:00:00Z", on: screen)
        try await choose("time", "2000-01-01T15:00:00Z", on: screen)
        try await TileServer.mapTilesArrive()
        try await Task.sleep(for: .seconds(1))
        // The first place lies in the shade, the others in the sun.
        let places = [(0.0, 55.0), (45, 20), (45, 50), (110, 50)]
        let before = try await colours(at: places, on: screen)
        try await tap(".overlay-switch", on: screen)
        try await overlayIsThere(screen)
        let after = try await colours(at: places, on: screen)
        // LOOK-1: shade at 60 % over the map.
        let shade = zip(before[0], [0x3a, 0x64, 0x96]).map { 0.4 * Double($0) + 0.6 * Double($1) }
        for (now, expected) in zip(after[0], shade) { XCTAssertEqual(Double(now), expected, accuracy: 4, "\(after) from \(before)") }
        for (now, map) in zip(after.dropFirst().joined(), before.dropFirst().joined()) {
            XCTAssertEqual(Double(now), Double(map), accuracy: 4, "\(after) from \(before)")
        }

        // The iPhone ends the page alone when it needs the memory.
        try await run("window.before = 'the last page'", on: screen)
        screen.webView.perform(NSSelectorFromString("_killWebContentProcess"))
        try await overlayIsThere(screen)
        let time = try await selected(screen)
        XCTAssertEqual(time, ["Sun 21 Dec 2025", "15:00"])
        let again = try await colours(at: places, on: screen)
        for (now, then) in zip(again.joined(), after.joined()) { XCTAssertEqual(Double(now), Double(then), accuracy: 4) }

        try await reopen(screen, isLaunch: true, at: interlaken)
        try await overlayIsThere(screen)
        try await tap(".overlay-switch", on: screen)
        try await reopen(screen, isLaunch: true, at: interlaken)
        try await sunIsThere(screen)
        let isOn = try await run("return document.querySelector('.overlay-switch').ariaChecked", on: screen) as? String
        XCTAssertEqual(isOn, "false")
    }

    /// E04-REQ-18, E04-REQ-20, E04-REQ-33: a simulated iPhone is no measure, so that its times are only reported.
    func testHowLongTheOverlayTakes() async throws {
        for zoom in [12, 11] {
            let screen = try await screen(kept: [
                .state: "{\"view\":{\"lat\":46.6863,\"lon\":7.8632,\"zoom\":\(zoom)}}",
                .settings: known(#""overlay":true,"timings":true,"dayState":true"#),
            ])
            bring(screen, to: "Europe/Zurich")
            try await choose("date", "2025-12-21T00:00:00Z", on: screen)
            try await choose("time", "2000-01-01T12:00:00Z", on: screen)
            try await overlayIsThere(screen)
            func line(_ name: String) async throws -> String {
                let script = """
                    const line = [...document.querySelectorAll('.debug > *')].find((line) => line.firstElementChild.textContent === '\(name)');
                    return line?.lastElementChild.textContent ?? '';
                    """
                return try await run(script, on: screen) as! String
            }
            print("OVERLAY at \(zoom):", try await line("Overlay (tiles)"))
            guard zoom == 12 else { continue }
            try await eventually("the whole day", within: 220) {
                let steps = try await line("Steps ready").split(whereSeparator: { !$0.isNumber })
                return steps.count == 2 && steps[0] == steps[1]
            }
            print("DAY", try await line("Whole day"))
        }
    }

    private var version: String {
        Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as! String
    }
}
