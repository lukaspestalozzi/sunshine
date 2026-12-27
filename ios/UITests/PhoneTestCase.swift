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

    /// Starts the app as after a fresh install.
    func launch() {
        // The start would end the app of the test before while it is in front. iOS takes that for a crash, if the app has
        // only just started, and then forgets at the next returns what the user had open.
        if app.state == .runningForeground { leaveAndEnd() }
        app.launchArguments.append("--fresh")
        app.launch()
        app.launchArguments.removeAll { $0 == "--fresh" }
        XCTAssertTrue(app.staticTexts["46.8182° N, 8.2275° E"].waitForExistence(timeout: 60))
    }

    /// Leaves the app, and then ends it as iOS does when it needs the memory.
    func leaveAndEnd() {
        XCUIDevice.shared.press(.home)
        XCTAssertTrue(app.wait(for: .runningBackground, timeout: 20) || app.state == .runningBackgroundSuspended)
        sleep(3)
        app.terminate()
        XCTAssertTrue(app.wait(for: .notRunning, timeout: 20))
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

    func picture(_ name: String) -> XCTAttachment {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        return attachment
    }
}
