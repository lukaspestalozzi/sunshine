import WebKit
import XCTest

@testable import Sunshine

/// The page inside the shell's web view.
@MainActor
final class PageTests: XCTestCase {
    private func screen(showing address: String) async throws -> PageScreen {
        try await TileServer.reset()
        let screen = PageScreen(gate: Gate(userAgent: Servers.userAgent))
        let scene = UIApplication.shared.connectedScenes.first as! UIWindowScene
        let window = UIWindow(windowScene: scene)
        window.rootViewController = screen
        window.makeKeyAndVisible()
        addTeardownBlock { @MainActor in window.isHidden = true }
        if address != PageAddress.page.absoluteString {
            screen.webView.load(URLRequest(url: URL(string: address)!))
        }
        return screen
    }

    private func wait(_ what: String, until condition: () async throws -> Bool) async throws {
        for _ in 0..<150 {
            if try await condition() { return }
            try await Task.sleep(for: .milliseconds(200))
        }
        XCTFail("Still waiting for: \(what)")
    }

    /// AD-3, AD-4, AD-5: tiles through the shell, for the page and for one of our own workers.
    func testContractOfThePort() async throws {
        let screen = try await screen(showing: "sunshine://app/dist-contract/contract/index.html")
        try await wait("the contract page") { screen.webView.title == "done" }
        let text = try await screen.webView.evaluateJavaScript("document.body.textContent") as! String
        let results = try JSONDecoder().decode([String: String].self, from: Data(text.utf8))
        print("CONTRACT", results)
        XCTAssertGreaterThanOrEqual(results.count, 5)
        for (check, result) in results { XCTAssertEqual(result, "pass", check) }
    }

    /// E01-REQ-01, E01-REQ-13, E01-REQ-35
    func testTheMapGetsItsTilesThroughTheShell() async throws {
        let screen = try await screen(showing: PageAddress.page.absoluteString)
        try await wait("tiles of zoom 11") {
            try await TileServer.log().filter { $0.path.hasPrefix("/11/") && $0.status == 200 }.count >= 6
        }
        for entry in try await TileServer.log() {
            XCTAssertEqual(entry.userAgent, "Sunshine/\(version) (iOS; com.sunshine.app)")
        }
        let text = try await screen.webView.evaluateJavaScript("document.querySelector('.pill').textContent") as? String
        XCTAssertEqual(text, "46.8182° N, 8.2275° E")
        let agent = try await screen.webView.evaluateJavaScript("navigator.userAgent") as? String
        print("WEB VIEW", agent ?? "", UIDevice.current.systemVersion)
    }

    /// AD-4: the page itself reaches no server.
    func testThePageCannotAskAServer() async throws {
        let screen = try await screen(showing: PageAddress.page.absoluteString)
        try await wait("the map") { try await !TileServer.log().isEmpty }
        let result = try await screen.webView.callAsyncJavaScript(
            "return await fetch('http://127.0.0.1:8123/10/1/1.png').then(() => 'reached', () => 'refused')",
            contentWorld: .page)
        XCTAssertEqual(result as? String, "refused")
        let log = try await TileServer.log()
        XCTAssertFalse(log.contains { $0.path == "/10/1/1.png" })
    }

    private var version: String {
        Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as! String
    }
}
