import WebKit
import XCTest

@testable import Sunshine

/// The page inside the shell's web view.
@MainActor
final class PageTests: XCTestCase {
    /// The app's own screen, with this page loaded anew. `rule` is for the tile server.
    private func screen(showing address: URL = PageAddress.page, rule: TileServer.Rule? = nil) async throws -> PageScreen {
        let screen = try await emptyScreen()
        try await TileServer.reset()
        if let rule { try await TileServer.setRule(rule) }
        screen.webView.load(URLRequest(url: address))
        try await eventually("the page") { screen.webView.url == address && !screen.webView.isLoading }
        return screen
    }

    private func coordinates(_ screen: PageScreen) async throws -> String? {
        try await screen.webView.evaluateJavaScript("document.querySelector('.pill')?.textContent") as? String
    }

    /// AD-3, AD-4, AD-5: tiles through the shell, for the page and for one of our own workers.
    func testContractOfThePort() async throws {
        let screen = try await screen(showing: URL(string: "sunshine://app/dist-contract/contract/index.html")!)
        try await eventually("the contract page") { screen.webView.title == "done" }
        let text = try await screen.webView.evaluateJavaScript("document.body.textContent") as! String
        let results = try JSONDecoder().decode([String: String].self, from: Data(text.utf8))
        print("CONTRACT", results)
        XCTAssertGreaterThanOrEqual(results.count, 5)
        for (check, result) in results { XCTAssertEqual(result, "pass", check) }
    }

    /// E01-REQ-01, E01-REQ-13, E01-REQ-35
    func testTheMapGetsItsTilesThroughTheShell() async throws {
        let screen = try await screen()
        try await eventually("tiles of zoom 11") {
            try await TileServer.log().filter { $0.path.hasPrefix("/11/") && $0.status == 200 }.count >= 6
        }
        for entry in try await TileServer.log() {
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

    private var version: String {
        Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as! String
    }
}
