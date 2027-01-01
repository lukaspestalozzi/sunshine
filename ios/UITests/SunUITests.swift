import XCTest

/// The panel with the sun, and the iPhone's own pickers.
final class SunUITests: PhoneTestCase {
    private func when(_ kind: String) -> XCUIElement {
        // The date begins with its day, the time with a digit.
        let pattern = kind == "Date" ? #"[A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2}.*"# : #"\d\d:\d\d.*"#
        return app.webViews.buttons.matching(NSPredicate(format: "label MATCHES %@", pattern)).firstMatch
    }

    private var selected: [String] { [when("Date").label, when("Time").label] }

    private func open(_ kind: String) {
        when(kind).tap()
        XCTAssertTrue(app.navigationBars[kind].waitForExistence(timeout: 10))
        sleep(1)
    }

    private func close(_ kind: String, by action: () -> Void) {
        action()
        XCTAssertTrue(app.navigationBars[kind].waitForNonExistence(timeout: 10))
        sleep(1)
    }

    private func turnWheels(to values: [String]) {
        for (i, value) in values.enumerated() { app.pickerWheels.element(boundBy: i).adjust(toPickerWheelValue: value) }
    }

    /// E03-REQ-26 to E03-REQ-29: with the finger. What the times of the sun then say, PageTests check.
    func testThePhonesPickers() {
        launch()
        add(picture("sun"))
        let before = selected
        open("Date")
        add(picture("picker-date"))
        let day = before[0].contains(" 15 ") ? "16" : "15"
        app.datePickers.staticTexts[day].firstMatch.tap()
        sleep(1)
        close("Date") { app.buttons["OK"].tap() }
        XCTAssertTrue(selected[0].contains(" \(day) "), selected[0])
        XCTAssertEqual(selected[1], before[1])
        open("Time")
        XCTAssertEqual(app.pickerWheels.count, 2, "24 hours")
        turnWheels(to: ["15", "30"])
        add(picture("picker-time"))
        close("Time") { app.buttons["OK"].tap() }
        XCTAssertEqual(selected[1], "15:30")

        let now = selected
        for kind in ["Date", "Time"] {
            for leave in ["Cancel", "the swipe down"] {
                open(kind)
                if kind == "Time" { turnWheels(to: ["03", "10"]) } else { app.datePickers.staticTexts["20"].firstMatch.tap() }
                close(kind) {
                    if leave == "Cancel" { return app.buttons["Cancel"].tap() }
                    // On a slow Mac, the sheet once sprang back.
                    for _ in 0..<3 where app.navigationBars[kind].exists {
                        let title = app.navigationBars[kind].coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.4))
                        title.press(
                            forDuration: 0.05, thenDragTo: title.withOffset(CGVector(dx: 0, dy: 600)), withVelocity: .fast,
                            thenHoldForDuration: 0)
                        sleep(2)
                    }
                }
                XCTAssertEqual(selected, now, "\(kind), \(leave)")
            }
        }
        XCTAssertEqual(coordinates, "46.8182° N, 8.2275° E")
    }

    /// E03-REQ-29, INFO-4: the app speaks English, whatever the iPhone speaks.
    func testThePickersOnAGermanPhoneWithATwelveHourClock() {
        app.launchArguments += ["-AppleLanguages", "(de)", "-AppleLocale", "de_CH", "-AppleICUForce12HourTime", "YES"]
        launch()
        open("Date")
        add(picture("picker-date-german"))
        let names = app.datePickers.buttons.allElementsBoundByIndex.map(\.label).joined(separator: ", ")
        print("DATE PICKER", names)
        XCTAssertNotNil(names.range(of: "January|February|March|April|May|June|July|August|September|October|November|December", options: .regularExpression), names)
        close("Date") { app.buttons["Cancel"].tap() }
        open("Time")
        add(picture("picker-time-german"))
        XCTAssertEqual(app.pickerWheels.count, 2, "24 hours")
        close("Time") { app.buttons["OK"].tap() }
    }

    /// The sheet and the panel in the low window of an iPhone on its side.
    func testThePickersOnTheSide() {
        launch()
        XCUIDevice.shared.orientation = .landscapeLeft
        sleep(3)
        add(picture("sun-side"))
        for kind in ["Date", "Time"] {
            open(kind)
            add(picture("picker-\(kind.lowercased())-side"))
            XCTAssertTrue(app.frame.contains(app.datePickers.firstMatch.frame), "\(app.datePickers.firstMatch.frame)")
            close(kind) { app.buttons["OK"].tap() }
        }
        open("Date")
        XCUIDevice.shared.orientation = .portrait
        sleep(3)
        add(picture("picker-date-turned"))
        XCTAssertTrue(app.frame.contains(app.datePickers.firstMatch.frame), "\(app.datePickers.firstMatch.frame)")
        close("Date") { app.buttons["OK"].tap() }
    }

    /// TEMP: a trial of the drag that begins beside the sun, between the path and the ridge. The page says what came.
    func testTrial() {
        launch()
        let sun = app.sliders["Time of day"]
        XCTAssertTrue(sun.waitForExistence(timeout: 20))
        let start = sun.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
        let isLeft = sun.frame.midX < app.frame.midX
        let trace = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'TRIAL'")).firstMatch
        XCTAssertTrue(trace.waitForExistence(timeout: 10))
        let before = selected
        // As the test that failed.
        drag(from: start, to: start.withOffset(CGVector(dx: isLeft ? 120 : -120, dy: -150)))
        print("TRIAL first", before[1], selected[1], trace.label)
        let beside = start.withOffset(CGVector(dx: isLeft ? 100 : -100, dy: 0))
        let up = CGVector(dx: isLeft ? 80 : -80, dy: -150)
        for step in 1...10 {
            app.buttons["Now"].tap()
            sleep(1)
            let now = selected[1]
            let frame = sun.frame
            drag(from: beside, to: beside.withOffset(up))
            print("TRIAL", step, frame.midX, frame.midY, now, selected[1], trace.label)
        }
        // With a time that a drag selected.
        app.buttons["Now"].tap()
        sleep(1)
        drag(from: start, to: start.withOffset(CGVector(dx: isLeft ? 20 : -20, dy: 0)))
        let moved = selected[1]
        drag(from: beside, to: beside.withOffset(up))
        print("TRIAL selected", moved, selected[1], trace.label)
        // From the ridge.
        app.buttons["Now"].tap()
        sleep(1)
        let low = beside.withOffset(CGVector(dx: 0, dy: 30))
        let now = selected[1]
        drag(from: low, to: low.withOffset(up))
        print("TRIAL land", now, selected[1], trace.label)
    }

    /// E03-REQ-13, E03-REQ-24: the finger leaves the panel and keeps the sun, and the map stays.
    func testTheSunFollowsTheFinger() {
        launch()
        let sun = app.sliders["Time of day"]
        XCTAssertTrue(sun.waitForExistence(timeout: 20))
        // At night, the sun waits at the edge.
        let start = sun.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
        let isLeft = sun.frame.midX < app.frame.midX
        let before = selected
        drag(from: start, to: start.withOffset(CGVector(dx: isLeft ? 120 : -120, dy: -150)))
        let after = selected
        XCTAssertNotEqual(after[1], before[1])
        XCTAssertEqual(Int(after[1].prefix(5).suffix(2))! % 5, 0, after[1])
        XCTAssertEqual(after[0], before[0])
        XCTAssertEqual(coordinates, "46.8182° N, 8.2275° E")
        app.buttons["Now"].tap()
        sleep(1)
        XCTAssertNotEqual(selected[1], after[1])

        // Beside the sun, the finger brings it along (INFO-5).
        let beside = start.withOffset(CGVector(dx: isLeft ? 100 : -100, dy: 0))
        drag(from: beside, to: beside.withOffset(CGVector(dx: isLeft ? 80 : -80, dy: -150)))
        XCTAssertNotEqual(selected[1], before[1])
        XCTAssertEqual(coordinates, "46.8182° N, 8.2275° E")
    }

    /// E03-REQ-35, E03-REQ-36
    func testTheHintStaysUntilGotItAndTheDetailsAsTheyWereLeft() {
        launch(untilGotIt: false)
        add(picture("hint"))
        app.terminate()
        app.launch()
        XCTAssertTrue(app.buttons["Got it"].waitForExistence(timeout: 60))
        app.buttons["Got it"].tap()
        XCTAssertTrue(app.buttons["Got it"].waitForNonExistence(timeout: 10))
        app.buttons["Show details"].tap()
        XCTAssertTrue(app.staticTexts["Day length"].waitForExistence(timeout: 10))
        sleep(1)
        app.terminate()
        app.launch()
        XCTAssertTrue(app.staticTexts["Day length"].waitForExistence(timeout: 60))
        sleep(1)
        XCTAssertFalse(app.buttons["Got it"].exists)
        add(picture("details"))
        XCUIDevice.shared.orientation = .landscapeLeft
        sleep(3)
        add(picture("details-side"))
    }

    /// E03-REQ-37: how it looks. That nothing is cut off, the browser tests check.
    func testTheLargestText() {
        app.launchArguments += ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]
        launch(untilGotIt: false)
        // The map has no room for the hint, whose answer nobody has to give (E03-REQ-36).
        XCTAssertFalse(app.buttons["Got it"].exists)
        add(picture("largest-text-sun"))
        open("Date")
        add(picture("largest-text-picker-date"))
        close("Date") { app.buttons["Cancel"].tap() }
        open("Time")
        add(picture("largest-text-picker-time"))
        close("Time") { app.buttons["Cancel"].tap() }
        XCUIDevice.shared.orientation = .landscapeLeft
        sleep(3)
        add(picture("largest-text-sun-side"))
    }
}
