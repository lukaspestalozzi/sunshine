import XCTest

/// `Sun and shade` in the hand, and its settings. What the map then shows, PageTests check.
final class OverlayUITests: PhoneTestCase {
    /// What VoiceOver says of the switch: `1` is on.
    private var isOn: Bool { control("Sun and shade").value as? String == "1" }

    /// Moves the thumb of a slider by so many pt.
    private func move(_ slider: XCUIElement, from share: Double, by distance: Double) {
        let thumb = slider.coordinate(withNormalizedOffset: CGVector(dx: share, dy: 0.5))
        drag(from: thumb, to: thumb.withOffset(CGVector(dx: distance, dy: 0)))
    }

    /// E04-REQ-01, E04-REQ-08, E04-REQ-29, APPLE-3
    func testTheSwitchStaysOnWhenTheUserComesBack() {
        launch()
        let overlay = control("Sun and shade")
        XCTAssertTrue(overlay.waitForExistence(timeout: 10))
        XCTAssertFalse(isOn)
        overlay.tap()
        sleep(1)
        XCTAssertTrue(isOn)
        XCTAssertEqual(coordinates, "46.8182° N, 8.2275° E")
        app.buttons["Map information"].tap()
        XCTAssertTrue(app.staticTexts["Shade"].waitForExistence(timeout: 10))
        XCTAssertTrue(app.staticTexts["Unknown"].exists)
        add(picture("overlay-card"))
        app.buttons["Map information"].tap()

        XCUIDevice.shared.press(.home)
        sleep(20)
        app.activate()
        XCTAssertTrue(overlay.waitForExistence(timeout: 20))
        XCTAssertTrue(isOn)
        add(picture("overlay-return"))
        leaveAndEnd()
        app.launch()
        XCTAssertTrue(overlay.waitForExistence(timeout: 60))
        XCTAssertTrue(isOn)
        XCUIDevice.shared.orientation = .landscapeLeft
        sleep(3)
        add(picture("overlay-side"))
        overlay.tap()
        sleep(1)
        XCTAssertFalse(isOn)
    }

    /// E04-REQ-09, E04-REQ-36 to E04-REQ-38: the swipe from the edge keeps what the sliders say.
    func testTheOpacityAndTheCustomResolution() {
        launch()
        control("Settings").tap()
        XCTAssertTrue(control("Start at").waitForExistence(timeout: 10))
        sleep(1)
        let opacity = app.sliders["Overlay opacity"]
        XCTAssertTrue(opacity.waitForExistence(timeout: 10))
        XCTAssertEqual(opacity.value as? String, "60 %")
        // `Fast`, `Normal`, `Detailed`, `Custom`
        control("Shade resolution").tap()
        XCTAssertTrue(app.buttons["Custom"].waitForExistence(timeout: 10))
        sleep(1)
        add(picture("resolutions"))
        app.buttons["Custom"].tap()
        XCTAssertTrue(control("Custom resolution").waitForExistence(timeout: 10))
        sleep(1)
        add(picture("opacity"))
        control("Custom resolution").tap()
        let cell = app.sliders["Cell size"]
        XCTAssertTrue(cell.waitForExistence(timeout: 10))
        sleep(1)
        XCTAssertEqual(cell.value as? String, "2 pt")
        // `2 pt` is the second of eight steps.
        move(cell, from: 0.17, by: cell.frame.width / 2)
        add(picture("custom-resolution"))
        let chosen = cell.value as! String
        XCTAssertNotEqual(chosen, "2 pt")
        swipeBack()
        XCTAssertTrue(app.buttons["Custom resolution \(chosen), 5 min"].waitForExistence(timeout: 10))
    }

    /// E04-REQ-39: how it looks. That nothing covers anything, the browser tests check.
    func testTheLargestText() {
        app.launchArguments += ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]
        launch(untilGotIt: false)
        control("Sun and shade").tap()
        sleep(3)
        add(picture("largest-text-overlay"))
        XCTAssertTrue(app.frame.contains(control("Sun and shade").frame))
        XCUIDevice.shared.orientation = .landscapeLeft
        sleep(3)
        add(picture("largest-text-overlay-side"))
    }
}
