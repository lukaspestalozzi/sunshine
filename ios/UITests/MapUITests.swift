import XCTest

@MainActor
final class MapUITests: XCTestCase {
    func testTheMapShows() throws {
        let app = XCUIApplication()
        app.launch()
        XCTAssertTrue(app.staticTexts["46.8182° N, 8.2275° E"].waitForExistence(timeout: 30))
        add(picture("upright"))
        XCUIDevice.shared.orientation = .landscapeLeft
        sleep(2)
        add(picture("side"))
        XCUIDevice.shared.orientation = .portrait
    }

    private func picture(_ name: String) -> XCTAttachment {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        return attachment
    }
}
