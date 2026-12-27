import XCTest

/// The settings, the page with the sources, and the swipe from the left edge, which leads back.
final class SettingsUITests: PhoneTestCase {
    /// What only the map, a page or a dialog has.
    private enum Sign: String {
        case map = "Map information", settings = "Start at", dialog = "Cancel", sources = "maplibre-gl"
    }

    private func assertIn(_ sign: Sign, line: UInt = #line) {
        XCTAssertTrue(control(sign.rawValue).waitForExistence(timeout: 10), "\(sign)", line: line)
        // The next touch comes after the transition.
        sleep(1)
    }

    private func open(_ name: String, _ sign: Sign, line: UInt = #line) {
        control(name).tap()
        assertIn(sign, line: line)
    }

    private func swipeBack() {
        let edge = app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: 1, dy: app.frame.height / 2))
        edge.press(forDuration: 0.05, thenDragTo: edge.withOffset(CGVector(dx: 250, dy: 0)), withVelocity: 600, thenHoldForDuration: 0)
    }

    /// E02-REQ-01, E02-REQ-08, E02-REQ-09, E02-REQ-15
    func testAChoiceIsOnTheMapAtOnceAndStillThereAfterARestart() {
        launch()
        open("Settings", .settings)
        add(picture("settings"))
        open("Coordinates", .dialog)
        add(picture("choice"))
        control("Swiss grid LV95").tap()
        XCTAssertTrue(app.buttons["Coordinates Swiss grid LV95"].waitForExistence(timeout: 10))
        open("Sources and licences", .sources)
        add(picture("sources"))
        control("Back").tap()
        assertIn(.settings)
        control("Back").tap()
        assertIn(.map)
        let place = app.staticTexts["2'660'201, 1'185'530"]
        XCTAssertTrue(place.exists)
        add(picture("swiss-grid"))
        app.terminate()
        app.launch()
        XCTAssertTrue(place.waitForExistence(timeout: 60))
    }

    /// E02-REQ-07, E02-REQ-08, E02-REQ-19, E02-REQ-20, E02-REQ-22, E02-REQ-24, E02-REQ-27
    func testTheTilesThatThePhoneKeeps() {
        launch()
        open("Settings", .settings)
        open("Browsed tiles limit", .dialog)
        control("128 MiB").tap()
        XCTAssertTrue(app.buttons["Browsed tiles limit 128 MiB each for map and elevation"].waitForExistence(timeout: 10))
        for name in ["Timings", "Tiles"] { control(name).tap() }
        add(picture("storage-and-debug"))
        control("Back").tap()
        assertIn(.map)
        XCTAssertTrue(control("network 1").waitForExistence(timeout: 60))
        add(picture("debug"))
        app.terminate()
        app.launch()
        XCTAssertTrue(control("storage 1").waitForExistence(timeout: 60))
        open("Settings", .settings)
        XCTAssertTrue(app.buttons["Browsed tiles limit 128 MiB each for map and elevation"].exists)
        control("Clear browsed tiles").tap()
        XCTAssertTrue(control("Browsed tiles cleared").waitForExistence(timeout: 10))
        add(picture("cleared"))
        app.terminate()
        app.launch()
        XCTAssertTrue(control("network 1").waitForExistence(timeout: 60))
    }

    /// E02-REQ-03, E02-REQ-04
    func testTheSwipeFromTheLeftEdgeLeadsUpOneLevelAtATime() {
        launch()
        drag(from: place(50, 100), to: place(-50, 60))
        let view = coordinates
        open("Settings", .settings)
        open("Sources and licences", .sources)
        swipeBack()
        assertIn(.settings)
        open("Coordinates", .dialog)
        swipeBack()
        assertIn(.settings)
        XCTAssertTrue(app.buttons["Coordinates Decimal"].exists)
        swipeBack()
        assertIn(.map)
        XCTAssertEqual(coordinates, view)
        // On the map, the edge belongs to the map.
        swipeBack()
        sleep(1)
        XCTAssertTrue(app.buttons["Map information"].exists)
        XCTAssertNotEqual(coordinates, view)
    }

    /// E02-REQ-04, on an iPad: the swipe begins on the map beside the panel, and the map stays where it is.
    func testTheSwipeBesideThePanelLeavesTheMapAsItIs() throws {
        launch()
        XCUIDevice.shared.orientation = .landscapeLeft
        sleep(3)
        try XCTSkipIf(app.frame.width < 840 || app.frame.height < 480, "The page covers the map")
        drag(from: place(50, 100), to: place(-50, 60))
        let view = coordinates
        open("Settings", .settings)
        add(picture("panel"))
        XCTAssertEqual(coordinates, view)
        swipeBack()
        XCTAssertTrue(control(Sign.settings.rawValue).waitForNonExistence(timeout: 10))
        sleep(1)
        XCTAssertEqual(coordinates, view)
    }

    /// E02-REQ-05, APPLE-3
    func testAfterIOSEndedTheAppTheDialogIsOpenAgain() {
        launch()
        drag(from: place(50, 100), to: place(-50, 60))
        let view = coordinates
        open("Settings", .settings)
        open("Start at", .dialog)
        leaveAndEnd()
        app.launch()
        XCTAssertTrue(control("Alps overview").waitForExistence(timeout: 60))
        sleep(1)
        swipeBack()
        assertIn(.settings)
        swipeBack()
        assertIn(.map)
        XCTAssertEqual(coordinates, view)
    }

    /// E02-REQ-05
    func testTheTurnedPhoneShowsTheSameDialogAndTheSamePage() {
        launch()
        open("Settings", .settings)
        open("Coordinates", .dialog)
        XCUIDevice.shared.orientation = .landscapeLeft
        sleep(3)
        XCTAssertGreaterThan(app.frame.width, app.frame.height)
        XCTAssertTrue(app.frame.contains(control("Cancel").frame))
        add(picture("choice-side"))
        control("Cancel").tap()
        assertIn(.settings)
        add(picture("settings-side"))
        XCUIDevice.shared.orientation = .portrait
        sleep(3)
        assertIn(.settings)
        control("Back").tap()
        assertIn(.map)
        XCTAssertEqual(coordinates, "46.8182° N, 8.2275° E")
    }

    /// E02-REQ-27: how it looks. That nothing is cut off, PageTests check.
    func testTheLargestText() {
        app.launchArguments += ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]
        launch()
        control("Settings").tap()
        XCTAssertTrue(control("Coordinates").waitForExistence(timeout: 10))
        sleep(1)
        add(picture("largest-text-settings"))
        control("Coordinates").tap()
        XCTAssertTrue(control("Swiss grid LV95").waitForExistence(timeout: 10))
        sleep(1)
        add(picture("largest-text-choice"))
    }
}
