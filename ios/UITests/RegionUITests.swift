import XCTest

/// The page `Offline maps` with the fingers and the iPhone's own keyboard. What it downloads, PageTests and LoaderTests check.
final class RegionUITests: PhoneTestCase {
    private var keyboard: XCUIElement { app.keyboards.firstMatch }

    private func openPage() {
        control("Settings").tap()
        XCTAssertTrue(control("Offline maps").waitForExistence(timeout: 10))
        // The next touch comes after the transition.
        sleep(1)
        control("Offline maps").tap()
        XCTAssertTrue(control("Download visible area").waitForExistence(timeout: 10))
        sleep(1)
    }

    /// The region while it downloads. Its name comes before that.
    private var downloading: XCUIElement {
        app.webViews.buttons.matching(NSPredicate(format: "label CONTAINS ' Downloading '")).firstMatch
    }

    /// E07-REQ-01, E07-REQ-03, E07-REQ-08, E07-REQ-12, E07-REQ-15, E07-REQ-24, E07-REQ-31, E07-REQ-34
    func testAnAreaIsDownloadedRenamedAndDeleted() async throws {
        launch()
        openPage()
        XCTAssertTrue(control("Zoom in to map zoom 11 or more to download an area").exists)
        add(picture("offline-maps-too-large"))
        control("Back").tap()
        sleep(1)
        control("Back").tap()
        XCTAssertTrue(control("Map information").waitForExistence(timeout: 10))
        sleep(1)
        for _ in 0..<2 {
            place(0, 0).doubleTap()
            sleep(1)
        }
        openPage()
        add(picture("offline-maps"))
        // So slow, it lasts longer than all that follows.
        try await TileServer.setRule(.init(delay: 1000))
        control("Download visible area").tap()
        XCTAssertTrue(control("Added to the list below.").waitForExistence(timeout: 10))
        XCTAssertTrue(downloading.waitForExistence(timeout: 10))

        app.buttons["Rename region"].tap()
        XCTAssertTrue(app.textFields["Name of the region"].waitForExistence(timeout: 10))
        XCTAssertTrue(keyboard.waitForExistence(timeout: 20), "The keyboard is there")
        // On its first start, an iPhone explains its keyboard before it lets anyone type.
        let explained = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Continu'")).firstMatch
        if explained.exists { explained.tap() }
        sleep(1)
        add(picture("offline-maps-rename"))
        XCTAssertLessThan(app.buttons["Save"].frame.maxY, keyboard.frame.minY, "The buttons are clear of the keyboard")
        // The old name is selected.
        app.textFields["Name of the region"].typeText("Ost")
        app.buttons["Save"].tap()
        XCTAssertTrue(control("Ost Downloading").waitForExistence(timeout: 10))
        XCTAssertTrue(keyboard.waitForNonExistence(timeout: 10))
        sleep(1)
        add(picture("offline-maps-downloading"))

        // The simulator gives no time in the background. At the return it goes on.
        XCUIDevice.shared.press(.home)
        sleep(5)
        let before = try await TileServer.everything().count
        sleep(3)
        let after = try await TileServer.everything().count
        XCTAssertEqual(after, before)
        app.activate()
        XCTAssertTrue(downloading.waitForExistence(timeout: 20))
        try await more(than: after)
        // Also after iOS has ended the app.
        leaveAndEnd()
        let ended = try await TileServer.everything().count
        app.launch()
        XCTAssertTrue(downloading.waitForExistence(timeout: 60))
        try await more(than: ended)

        // The page comes back 58 pt too high and moves down when the iPhone tells it where its status bar ends. A tap in
        // between goes to where the button was.
        sleep(1)
        app.buttons["Delete region"].tap()
        XCTAssertTrue(app.buttons["Delete"].waitForExistence(timeout: 10))
        sleep(1)
        add(picture("offline-maps-delete"))
        app.buttons["Delete"].tap()
        XCTAssertTrue(control("No offline regions yet").waitForExistence(timeout: 10))
    }

    /// Waits until the app has asked for more tiles.
    private func more(than count: Int) async throws {
        for _ in 0..<30 {
            if try await TileServer.everything().count > count + 5 { return }
            try await Task.sleep(for: .seconds(1))
        }
        XCTFail("The download doesn't go on")
    }

    /// E07-REQ-31: how it looks. That nothing is cut off, the browser tests check.
    func testTheLargestText() {
        app.launchArguments += ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]
        launch()
        openPage()
        add(picture("largest-text-offline-maps"))
    }
}
