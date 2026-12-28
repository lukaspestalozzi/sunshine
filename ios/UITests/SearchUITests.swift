import XCTest

/// The search with the iPhone's own keyboard. What it finds and keeps, PageTests check, too.
final class SearchUITests: PhoneTestCase {
    private var field: XCUIElement { app.webViews.searchFields.firstMatch }
    private var keyboard: XCUIElement { app.keyboards.firstMatch }
    private let first = "Lauterbrunnen"

    /// Opens the search as a finger does. The keyboard comes by itself.
    private func openSearch(line: UInt = #line) {
        control("Search places").tap()
        XCTAssertTrue(field.waitForExistence(timeout: 10), line: line)
        XCTAssertTrue(keyboard.waitForExistence(timeout: 20), "The keyboard is there", line: line)
        // On its first start, an iPhone explains its keyboard before it lets anyone type.
        let explained = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Continu'")).firstMatch
        if explained.exists { explained.tap() }
        sleep(1)
    }

    /// The start of an entry's name.
    private func entry(_ title: String) -> XCUIElement { control(title) }

    /// A finger in the middle of the screen that moves up or down and then rests, so that nothing slides on.
    private func swipe(from y: Double, by distance: Double) {
        let start = app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: app.frame.width / 2, dy: y))
        let end = start.withOffset(CGVector(dx: 0, dy: distance))
        start.press(forDuration: 0.05, thenDragTo: end, withVelocity: 600, thenHoldForDuration: 0.3)
        sleep(1)
    }

    /// E05-REQ-01, E05-REQ-02, E05-REQ-08, E05-REQ-14, E05-REQ-21, E05-REQ-24, E05-REQ-37: on an iPhone that speaks French.
    func testAPlaceIsFoundWithTheKeyboardAndThenLiesUnderTheCrosshair() async throws {
        app.launchArguments += ["-AppleLanguages", "(fr)", "-AppleLocale", "fr_CH"]
        launch()
        openSearch()
        add(picture("search"))
        field.typeText("lau")
        XCTAssertTrue(entry(first).waitForExistence(timeout: 20))
        sleep(1)
        add(picture("search-lau"))
        let questions = try await TileServer.searchLog()
        XCTAssertEqual(questions, ["q=lau&lat=46.8&lon=8.2&limit=10&lang=default"])
        control("Clear").tap()
        XCTAssertTrue(entry(first).waitForNonExistence(timeout: 10))
        XCTAssertTrue(keyboard.exists, "The keyboard stays")
        field.typeText("lau")
        XCTAssertTrue(entry(first).waitForExistence(timeout: 20))
        // The last line can be read above the keyboard. Its suggestions and the bar above them aren't part of its frame.
        let sources = control("Photon")
        let bar = app.toolbars.firstMatch
        for _ in 0..<6 where sources.frame.maxY > bar.frame.minY { swipe(from: bar.frame.minY - 30, by: -200) }
        add(picture("search-end"))
        XCTAssertLessThanOrEqual(sources.frame.maxY, bar.frame.minY)
        XCTAssertGreaterThan(sources.frame.minY, field.frame.maxY)
        // A swipe that begins on the suggestions is the keyboard's. The app goes on as before.
        swipe(from: keyboard.frame.minY - 20, by: -200)
        swipe(from: 200, by: 250)
        entry(first).tap()
        XCTAssertTrue(app.staticTexts["46.5939° N, 7.9078° E"].waitForExistence(timeout: 20))
        XCTAssertTrue(keyboard.waitForNonExistence(timeout: 10))
        sleep(1)
        add(picture("search-chosen"))
        openSearch()
        XCTAssertTrue(entry(first).waitForExistence(timeout: 10))
        add(picture("search-recent"))
    }

    /// E05-REQ-03, E05-REQ-05, E05-REQ-06, VIEW-4, APPLE-3
    func testTheTurnedPhoneKeepsTheListAndTheSwipeLeadsToTheMap() {
        launch()
        let view = coordinates
        openSearch()
        field.typeText("lau")
        XCTAssertTrue(entry(first).waitForExistence(timeout: 20))
        XCUIDevice.shared.orientation = .landscapeLeft
        sleep(3)
        XCTAssertGreaterThan(app.frame.width, app.frame.height)
        XCTAssertTrue(entry(first).exists)
        add(picture("search-side"))
        XCUIDevice.shared.orientation = .portrait
        sleep(3)
        XCTAssertTrue(entry(first).exists)
        // The key of the keyboard that searches makes room for the list.
        field.typeText("\n")
        XCTAssertTrue(keyboard.waitForNonExistence(timeout: 10))
        XCTAssertTrue(entry(first).exists)
        swipeBack()
        XCTAssertTrue(control("Map information").waitForExistence(timeout: 10))
        sleep(1)
        XCTAssertEqual(coordinates, view)
        XCTAssertTrue(control("Map information").isHittable)

        openSearch()
        leaveAndEnd()
        app.launch()
        XCTAssertTrue(field.waitForExistence(timeout: 60))
        XCTAssertTrue(entry("lau").exists, "What was typed is a recent entry")
        add(picture("search-return"))
    }

    /// E05-REQ-37: how it looks. That nothing is cut off, PageTests check.
    func testTheLargestText() {
        app.launchArguments += ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]
        launch()
        openSearch()
        add(picture("largest-text-search"))
        field.typeText("lau")
        XCTAssertTrue(entry(first).waitForExistence(timeout: 20))
        sleep(1)
        add(picture("largest-text-search-lau"))
    }
}
