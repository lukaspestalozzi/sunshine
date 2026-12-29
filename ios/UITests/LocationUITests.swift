import CoreLocation
import XCTest

/// The user's location, through the iPhone's own question and its own service. The state of the button, the dot and the
/// notices are tested in browsers, and what the app asks of the service in `LocatorTests`.
final class LocationUITests: PhoneTestCase {
    private let phone = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    private let settings = XCUIApplication(bundleIdentifier: "com.apple.Preferences")
    private let place = "46.6456° N, 7.6543° E"
    private let refused = "Location access is off for Sunshine."

    private var button: XCUIElement { app.buttons["My location"] }

    override func setUp() async throws {
        try await super.setUp()
        // The question of a test that failed would stay and be in the way of this one.
        let left = phone.alerts.firstMatch.buttons
        if left.count > 0 { left.element(boundBy: left.count - 1).tap() }
        app.resetAuthorizationStatus(for: .location)
        XCUIDevice.shared.location = XCUILocation(location: CLLocation(latitude: 46.6456, longitude: 7.6543))
    }

    /// The iPhone's question for access.
    private func question() -> XCUIElement {
        let alert = phone.alerts.firstMatch
        XCTAssertTrue(alert.waitForExistence(timeout: 20))
        return alert
    }

    private func row(_ start: String) -> XCUIElement {
        settings.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", start)).firstMatch
    }

    /// The settings make only the rows of their long lists that can be seen. While they make one, the iPhone can't say whether it
    /// can be tapped, and ends the test. So its place decides, away from the bars at both ends.
    private func scroll(to row: XCUIElement) {
        let middle = settings.frame.insetBy(dx: 0, dy: 120)
        for _ in 0..<10 {
            if row.exists, middle.contains(CGPoint(x: row.frame.midX, y: row.frame.midY)) { return }
            settings.swipeUp()
        }
    }

    /// Opens the page with the app's access to the location. The simulated iPhone opens its settings at their first page instead of
    /// the app's own, and its question has no switch for the approximate location. So the tests go there by hand.
    private func openAccess() {
        let access = row("Location")
        if !access.waitForExistence(timeout: 5) {
            print("SETTINGS opened at the first page")
            let apps = settings.descendants(matching: .any).matching(NSPredicate(format: "label == 'Apps'")).firstMatch
            scroll(to: apps)
            apps.tap()
            XCTAssertTrue(settings.navigationBars["Apps"].waitForExistence(timeout: 10))
            scroll(to: row("Sunshine"))
            row("Sunshine").tap()
        }
        XCTAssertTrue(access.waitForExistence(timeout: 10))
        access.tap()
        XCTAssertTrue(row("While Using the App").waitForExistence(timeout: 10))
    }

    /// E06-REQ-10, E06-REQ-11, E06-REQ-12, E06-REQ-04, E06-REQ-19
    func testTheFirstTapAsksAndGoesThere() {
        launch()
        sleep(5)
        XCTAssertFalse(phone.alerts.firstMatch.exists, "No tap, no question")
        XCTAssertEqual(coordinates, "46.8182° N, 8.2275° E")
        button.tap()
        let alert = question()
        add(picture("location-question"))
        XCTAssertTrue(alert.staticTexts["Sunshine shows where you are on the map and can move the map there."].exists)
        alert.buttons["Allow While Using App"].tap()
        XCTAssertTrue(app.staticTexts[place].waitForExistence(timeout: 30), coordinates)
        XCTAssertFalse(control(refused).exists)
        sleep(1)
        add(picture("location"))
        drag(from: self.place(60, 100), to: self.place(-60, 100))
        XCTAssertNotEqual(coordinates, place)
        add(picture("location-moved"))
        button.tap()
        XCTAssertTrue(app.staticTexts[place].waitForExistence(timeout: 10), coordinates)
    }

    /// E06-REQ-13, E06-REQ-17
    func testARefusalLeadsToTheSettings() {
        launch()
        button.tap()
        question().buttons.matching(NSPredicate(format: "label BEGINSWITH 'Don'")).firstMatch.tap()
        sleep(2)
        XCTAssertFalse(control(refused).exists, "The refusal itself needs no word")
        button.tap()
        XCTAssertTrue(control(refused).waitForExistence(timeout: 10))
        add(picture("location-refused"))
        app.webViews.buttons.matching(identifier: "Settings").allElementsBoundByIndex.last!.tap()
        XCTAssertTrue(settings.wait(for: .runningForeground, timeout: 20))
        sleep(2)
        add(picture("location-settings"))
        openAccess()
        row("While Using the App").tap()
        sleep(1)
        app.activate()
        sleep(3)
        XCTAssertFalse(control(refused).exists)
        XCTAssertEqual(coordinates, "46.8182° N, 8.2275° E", "The map waits for the next tap")
        button.tap()
        XCTAssertTrue(app.staticTexts[place].waitForExistence(timeout: 30), coordinates)
    }

    /// E06-REQ-16, E06-REQ-20
    func testTheApproximateLocationIsSaidAtEveryTap() {
        launch()
        button.tap()
        question().buttons.matching(NSPredicate(format: "label BEGINSWITH 'Don'")).firstMatch.tap()
        settings.terminate()
        settings.launch()
        openAccess()
        row("While Using the App").tap()
        let precise = settings.switches["Precise Location"]
        XCTAssertTrue(precise.waitForExistence(timeout: 10))
        precise.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.5)).tap()
        sleep(1)
        add(picture("location-precise-off"))
        app.activate()
        sleep(3)
        button.tap()
        let notice = control("Approximate location only. Allow precise location for your exact position.")
        XCTAssertTrue(notice.waitForExistence(timeout: 10))
        let start = app.staticTexts["46.8182° N, 8.2275° E"]
        XCTAssertTrue(start.waitForNonExistence(timeout: 30), "The map goes there")
        sleep(1)
        add(picture("location-approximate"))
        print("APPROXIMATE", coordinates)
        XCTAssertTrue(notice.waitForNonExistence(timeout: 20))
        button.tap()
        XCTAssertTrue(notice.waitForExistence(timeout: 10))
    }

    /// E06-REQ-27 to E06-REQ-30
    func testSunshineStartsWhereTheUserIs() {
        launch()
        control("Settings").tap()
        XCTAssertTrue(control("Start at").waitForExistence(timeout: 10))
        sleep(1)
        control("Start at").tap()
        sleep(1)
        add(picture("location-start-at"))
        app.webViews.descendants(matching: .any).matching(NSPredicate(format: "label == 'My location'")).allElementsBoundByIndex
            .first { $0.isHittable }!.tap()
        question().buttons.matching(NSPredicate(format: "label BEGINSWITH 'Don'")).firstMatch.tap()
        let note = control("Start at My location Location access is off: the map opens at the last view.")
        XCTAssertTrue(note.waitForExistence(timeout: 10))
        sleep(1)
        add(picture("location-note"))
        app.terminate()

        // Without access, the start is a quiet one.
        app.launch()
        XCTAssertTrue(app.staticTexts["46.8182° N, 8.2275° E"].waitForExistence(timeout: 60))
        sleep(3)
        XCTAssertFalse(phone.alerts.firstMatch.exists)
        XCTAssertFalse(control(refused).exists)
        app.terminate()

        app.resetAuthorizationStatus(for: .location)
        app.launch()
        XCTAssertTrue(button.waitForExistence(timeout: 60))
        sleep(2)
        button.tap()
        question().buttons["Allow While Using App"].tap()
        XCTAssertTrue(app.staticTexts[place].waitForExistence(timeout: 30), coordinates)
        app.terminate()
        // With access, the map goes there by itself.
        XCUIDevice.shared.location = XCUILocation(location: CLLocation(latitude: 46.5512, longitude: 7.9011))
        app.launch()
        XCTAssertTrue(app.staticTexts["46.5512° N, 7.9011° E"].waitForExistence(timeout: 60), coordinates)
    }
}
