import XCTest

@testable import Sunshine

/// Waits up to 60 s.
@MainActor
func eventually(_ what: String, within seconds: Int = 60, until condition: () async throws -> Bool) async throws {
    for _ in 0..<seconds * 5 {
        if try await condition() { return }
        try await Task.sleep(for: .milliseconds(200))
    }
    XCTFail("Still waiting for: \(what)")
}

/// The app's own screen with an empty page.
@MainActor
func emptyScreen() async throws -> PageScreen {
    let scene = UIApplication.shared.connectedScenes.first as! UIWindowScene
    let screen = scene.windows.first!.rootViewController as! PageScreen
    screen.webView.load(URLRequest(url: URL(string: "about:blank")!))
    try await eventually("the empty page") { screen.webView.url?.scheme == "about" && !screen.webView.isLoading }
    return screen
}
