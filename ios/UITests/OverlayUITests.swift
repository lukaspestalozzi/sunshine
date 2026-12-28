import XCTest

/// `Sun and shade` in the hand, and its settings. What the map then shows, PageTests check.
final class OverlayUITests: PhoneTestCase {
    /// What VoiceOver says of the switch: `1` is on.
    private var isOn: Bool { control("Sun and shade").value as? String == "1" }

    /// Moves the knob of a slider by so many pt. The finger comes down beside it, as fingers do (LOOK-5).
    private func move(_ slider: XCUIElement, from share: Double, by distance: Double) {
        let finger = slider.coordinate(withNormalizedOffset: CGVector(dx: share, dy: 0.5)).withOffset(CGVector(dx: 0, dy: 15))
        drag(from: finger, to: finger.withOffset(CGVector(dx: distance, dy: 0)))
    }

    /// How many steps of the day are ready, from the line `Steps ready 12 of 101`.
    private var stepsReady: Int? {
        control("Steps ready").label.split(separator: " ").dropFirst(2).first.flatMap { Int($0) }
    }

    /// E04-REQ-01, E04-REQ-08, E04-REQ-29, APPLE-3
    func testTheSwitchStaysOnAndTheDayGoesOnWhenTheUserComesBack() {
        launch()
        control("Settings").tap()
        XCTAssertTrue(control("Day state").waitForExistence(timeout: 10))
        sleep(1)
        control("Day state").tap()
        swipeBack()
        sleep(1)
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

        // At zoom 12 the overlay is computed, with a whole day behind it.
        for _ in 0..<2 {
            place(0, 0).doubleTap()
            sleep(1)
        }
        let computing = app.staticTexts["Computing sun and shade …"]
        XCTAssertTrue(computing.waitForNonExistence(timeout: 60))
        let before = stepsReady
        XCTAssertNotNil(before)
        XCUIDevice.shared.press(.home)
        sleep(20)
        app.activate()
        XCTAssertTrue(overlay.waitForExistence(timeout: 20))
        XCTAssertTrue(isOn)
        XCTAssertFalse(computing.exists)
        XCTAssertGreaterThanOrEqual(stepsReady ?? 0, before ?? 1)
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
        move(cell, from: 0.19, by: cell.frame.width / 2)
        add(picture("custom-resolution"))
        let chosen = cell.value as! String
        XCTAssertNotEqual(chosen, "2 pt")
        // Turned, the page is the same.
        XCUIDevice.shared.orientation = .landscapeLeft
        sleep(3)
        XCTAssertEqual(cell.value as? String, chosen)
        add(picture("custom-resolution-side"))
        XCUIDevice.shared.orientation = .portrait
        sleep(3)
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
