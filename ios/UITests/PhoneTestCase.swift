import XCTest

/// The app as a user has it in hand, against the tests' own tile server.
@MainActor
class PhoneTestCase: XCTestCase {
    let app = XCUIApplication()

    override func setUp() async throws {
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
        try await TileServer.reset()
    }

    /// Starts the app as after a fresh install. Most tests begin after the hint of the first start.
    func launch(untilGotIt: Bool = true) {
        app.launchArguments.append("--fresh")
        app.launch()
        app.launchArguments.removeAll { $0 == "--fresh" }
        XCTAssertTrue(app.staticTexts["46.8182° N, 8.2275° E"].waitForExistence(timeout: 60))
        let isThere = app.buttons["Got it"].waitForExistence(timeout: 10)
        // The largest text may leave no room for the hint.
        if !isThere && app.launchArguments.contains("UICTContentSizeCategoryAccessibilityXXXL") { return }
        XCTAssertTrue(isThere)
        guard untilGotIt else { return }
        app.buttons["Got it"].tap()
        XCTAssertTrue(app.buttons["Got it"].waitForNonExistence(timeout: 10))
    }

    /// Leaves the app, and then ends it as iOS does when it needs the memory.
    func leaveAndEnd() {
        XCUIDevice.shared.press(.home)
        XCTAssertTrue(app.wait(for: .runningBackground, timeout: 20) || app.state == .runningBackgroundSuspended)
        sleep(3)
        app.terminate()
        XCTAssertTrue(app.wait(for: .notRunning, timeout: 20))
    }

    /// A control of the page by the start of its name, whatever the tests take it for.
    func control(_ name: String) -> XCUIElement {
        app.webViews.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", name)).firstMatch
    }

    var coordinates: String {
        app.staticTexts.matching(NSPredicate(format: "label CONTAINS '° N'")).firstMatch.label
    }

    /// The crosshair, from DESIGN.md: 41 % from the top, or 112 pt in a low window.
    func place(_ dx: Double, _ dy: Double) -> XCUICoordinate {
        let size = app.frame.size
        let top = size.height < 480 ? 112 : 0.41 * size.height
        return app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: size.width / 2 + dx, dy: top + dy))
    }

    /// The fingers rest before they lift, so that nothing glides on.
    func drag(from start: XCUICoordinate, to end: XCUICoordinate) {
        start.press(forDuration: 0.05, thenDragTo: end, withVelocity: 300, thenHoldForDuration: 0.3)
        sleep(1)
    }

    func swipeBack() {
        let edge = app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: 1, dy: app.frame.height / 2))
        edge.press(forDuration: 0.05, thenDragTo: edge.withOffset(CGVector(dx: 250, dy: 0)), withVelocity: 600, thenHoldForDuration: 0)
    }

    func picture(_ name: String) -> XCTAttachment {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        return attachment
    }
}
