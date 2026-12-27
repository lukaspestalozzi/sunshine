import XCTest

/// TEMPORARY: when does iOS give back the sign of a return?
@MainActor
final class DiagnosisUITests: XCTestCase {
    private let app = XCUIApplication()
    private let phone = XCUIApplication(bundleIdentifier: "com.apple.springboard")

    override func setUp() async throws {
        XCUIDevice.shared.orientation = .portrait
    }

    private func leave(_ rest: UInt32) {
        XCUIDevice.shared.press(.home)
        XCTAssertTrue(app.wait(for: .runningBackground, timeout: 20) || app.state == .runningBackgroundSuspended)
        sleep(rest)
    }

    private func start(_ arguments: [String]) {
        app.launchArguments = arguments
        app.launch()
        XCTAssertTrue(app.staticTexts["46.8182° N, 8.2275° E"].waitForExistence(timeout: 60))
    }

    private func openCard() {
        app.buttons["Map information"].tap()
        XCTAssertTrue(app.links["Mapterhorn"].waitForExistence(timeout: 10))
    }

    private func say(_ way: String, _ n: Int) {
        print("RETURN \(way) \(n): card \(app.links["Mapterhorn"].waitForExistence(timeout: 5) ? "open" : "CLOSED")")
    }

    /// The app is never ended while it is in front.
    func test1Gently() {
        for n in 1...8 {
            if n > 1 { leave(3); app.terminate() }
            start(["--fresh"])
            openCard()
            leave(3)
            app.terminate()
            start([])
            say("gently", n)
        }
    }

    /// As the tests do it: the next start ends the app while it is in front.
    func test2InFront() {
        for n in 1...5 {
            start(["--fresh"])
            openCard()
            leave(3)
            app.terminate()
            start([])
            say("in front", n)
        }
    }

    /// The same with iOS told to keep the sign in spite of a crash.
    func test3InFrontKept() {
        for n in 1...5 {
            start(["--fresh", "-UIStateRestorationDeveloperMode", "YES"])
            openCard()
            leave(3)
            app.terminate()
            start(["-UIStateRestorationDeveloperMode", "YES"])
            say("in front, developer mode", n)
        }
    }

    /// Does the sign come back by itself after that?
    func test4GentlyAgain() {
        for n in 1...5 {
            leave(3)
            app.terminate()
            start(["--fresh"])
            openCard()
            leave(3)
            app.terminate()
            start([])
            say("gently again", n)
        }
    }

    /// The user closes the app when it has rested for a while: a launch.
    func test5ClosedByTheUser() {
        for n in 1...3 {
            if n > 1 { leave(3); app.terminate() }
            start(["--fresh"])
            openCard()
            leave(40)
            print("RETURN closed by the user \(n): state before \(app.state.rawValue)")
            func middle(_ y: Double) -> XCUICoordinate { phone.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: y)) }
            middle(0.999).press(forDuration: 0.1, thenDragTo: middle(0.6), withVelocity: .slow, thenHoldForDuration: 1)
            sleep(1)
            middle(0.5).press(forDuration: 0.05, thenDragTo: middle(0.05), withVelocity: .fast, thenHoldForDuration: 0)
            print("RETURN closed by the user \(n): gone \(app.wait(for: .notRunning, timeout: 20))")
            start([])
            say("closed by the user", n)
        }
    }
}
