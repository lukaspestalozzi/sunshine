import XCTest

/// TEMPORARY: how often does the app find itself as it was after iOS ended it?
@MainActor
final class DiagnosisUITests: XCTestCase {
    func testReturns() {
        let app = XCUIApplication()
        XCUIDevice.shared.orientation = .portrait
        for n in 1...12 {
            let rest = n % 2 == 0 ? 3 : 10
            app.launchArguments = ["--fresh"]
            app.launch()
            app.launchArguments = []
            XCTAssertTrue(app.staticTexts["46.8182° N, 8.2275° E"].waitForExistence(timeout: 60))
            app.buttons["Map information"].tap()
            XCTAssertTrue(app.links["Mapterhorn"].waitForExistence(timeout: 10))
            XCUIDevice.shared.press(.home)
            XCTAssertTrue(app.wait(for: .runningBackground, timeout: 20) || app.state == .runningBackgroundSuspended)
            sleep(UInt32(rest))
            app.terminate()
            XCTAssertTrue(app.wait(for: .notRunning, timeout: 20))
            app.launch()
            XCTAssertTrue(app.staticTexts["46.8182° N, 8.2275° E"].waitForExistence(timeout: 60))
            print("RETURN \(n) after \(rest) s: card \(app.links["Mapterhorn"].waitForExistence(timeout: 10) ? "open" : "CLOSED")")
        }
    }
}
