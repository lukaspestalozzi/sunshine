import XCTest

/// TEMPORARY: does the app know a return from a launch, however it ended before?
@MainActor
final class DiagnosisUITests: XCTestCase {
    private let app = XCUIApplication()

    override func setUp() async throws {
        XCUIDevice.shared.orientation = .portrait
    }

    private func start(_ arguments: [String] = []) {
        app.launchArguments = arguments
        app.launch()
        XCTAssertTrue(app.staticTexts["46.8182° N, 8.2275° E"].waitForExistence(timeout: 60))
    }

    private func openCard() {
        if app.links["Mapterhorn"].exists { return }
        app.buttons["Map information"].tap()
        XCTAssertTrue(app.links["Mapterhorn"].waitForExistence(timeout: 10))
    }

    private func endedByIOS(after rest: UInt32 = 3) {
        XCUIDevice.shared.press(.home)
        XCTAssertTrue(app.wait(for: .runningBackground, timeout: 20) || app.state == .runningBackgroundSuspended)
        sleep(rest)
        app.terminate()
        XCTAssertTrue(app.wait(for: .notRunning, timeout: 20))
    }

    private func closedByTheUser() {
        let phone = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        func middle(_ y: Double) -> XCUICoordinate { phone.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: y)) }
        middle(0.999).press(forDuration: 0.1, thenDragTo: middle(0.6), withVelocity: .slow, thenHoldForDuration: 1)
        sleep(1)
        middle(0.5).press(forDuration: 0.05, thenDragTo: middle(0.05), withVelocity: .fast, thenHoldForDuration: 0)
        XCTAssertTrue(app.wait(for: .notRunning, timeout: 20))
    }

    private func say(_ way: String, _ n: Int, open: Bool) {
        let isOpen = app.links["Mapterhorn"].waitForExistence(timeout: open ? 15 : 4)
        print("RETURN \(isOpen == open ? "right" : "WRONG") \(way) \(n): card \(isOpen ? "open" : "closed")")
    }

    func test1() {
        start(["--fresh"])
        for n in 1...6 {
            openCard()
            endedByIOS()
            start()
            say("ended by iOS", n, open: true)
            openCard()
            closedByTheUser()
            start()
            say("closed by the user", n, open: false)
        }
        for n in 1...3 {
            openCard()
            app.terminate()
            start()
            say("ended in front", n, open: false)
            openCard()
            endedByIOS()
            start()
            say("ended by iOS after an end in front", n, open: true)
        }
        for n in 1...3 {
            openCard()
            XCUIDevice.shared.press(.home)
            sleep(15)
            closedByTheUser()
            start()
            say("closed by the user after a rest", n, open: false)
            openCard()
            endedByIOS(after: 20)
            start()
            say("ended by iOS after a rest", n, open: true)
        }
    }
}
