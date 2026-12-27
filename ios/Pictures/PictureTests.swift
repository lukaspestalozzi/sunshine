import XCTest

/// Pictures of the app as it is delivered, with a few tiles of OpenTopoMap (E01-REQ-15).
@MainActor
final class PictureTests: XCTestCase {
    func testPictures() {
        let app = XCUIApplication()
        XCUIDevice.shared.orientation = .portrait
        app.launch()
        XCTAssertTrue(app.staticTexts["46.8182° N, 8.2275° E"].waitForExistence(timeout: 60))
        sleep(8)
        take("hint")
        app.buttons["Got it"].tap()
        sleep(1)
        take("map-upright")
        app.buttons["Map information"].tap()
        sleep(1)
        take("map-card")
        app.buttons["Map information"].tap()
        XCUIDevice.shared.orientation = .landscapeLeft
        sleep(8)
        take("map-side")
        XCUIDevice.shared.orientation = .portrait
    }

    private func take(_ name: String) {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }
}
