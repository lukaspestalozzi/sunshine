import XCTest

/// The app as a user has it in hand, against the tests' own tile server.
@MainActor
final class MapUITests: XCTestCase {
    private let app = XCUIApplication()

    override func setUp() async throws {
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
        try await TileServer.reset()
    }

    /// Starts the app as after a fresh install.
    private func launch() {
        app.launchArguments.append("--fresh")
        app.launch()
        app.launchArguments.removeAll { $0 == "--fresh" }
        XCTAssertTrue(app.staticTexts["46.8182° N, 8.2275° E"].waitForExistence(timeout: 60))
    }

    /// Leaves the app, and then ends it as iOS does when it needs the memory.
    private func leaveAndEnd() {
        XCUIDevice.shared.press(.home)
        XCTAssertTrue(app.wait(for: .runningBackground, timeout: 20) || app.state == .runningBackgroundSuspended)
        sleep(3)
        app.terminate()
        XCTAssertTrue(app.wait(for: .notRunning, timeout: 20))
    }

    /// Waits until every request is answered and none has followed for a while, at most 60 s.
    private func tilesArrive() async throws {
        var before = 0
        for _ in 0..<60 {
            sleep(1)
            let log = try await TileServer.log()
            if !log.isEmpty, log.count == before, log.allSatisfy({ $0.end != nil }) { return }
            before = log.count
        }
        XCTFail("Still waiting for the tiles")
    }

    private var coordinates: String {
        app.staticTexts.matching(NSPredicate(format: "label CONTAINS '° N'")).firstMatch.label
    }

    private var longitude: Double {
        Double(coordinates.split(separator: " ")[2].dropLast())!
    }

    /// The crosshair, from DESIGN.md: 41 % from the top, or 112 pt in a low window.
    private func place(_ dx: Double, _ dy: Double) -> XCUICoordinate {
        let size = app.frame.size
        let top = size.height < 480 ? 112 : 0.41 * size.height
        return app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: size.width / 2 + dx, dy: top + dy))
    }

    /// The fingers rest before they lift, so that nothing glides on.
    private func drag(from start: XCUICoordinate, to end: XCUICoordinate) {
        start.press(forDuration: 0.05, thenDragTo: end, withVelocity: 300, thenHoldForDuration: 0.3)
        sleep(1)
    }

    /// The map zoom, from the way that the coordinates go when a finger moves the map by 100 pt.
    private func zoom() -> Double {
        let before = longitude
        drag(from: place(50, 150), to: place(-50, 150))
        let moved = longitude - before
        drag(from: place(-50, 150), to: place(50, 150))
        return log2(100 * 360 / (512 * moved))
    }

    /// E01-REQ-01, E01-REQ-08, E01-REQ-30, E01-REQ-34
    func testStartsWithTheAlpsOverviewUprightAndOnItsSide() async throws {
        launch()
        try await tilesArrive()
        add(picture("upright"))
        let zooms = try await TileServer.log().map { $0.path.split(separator: "/")[0] }
        XCTAssertEqual(Set(zooms), ["11"])
        XCUIDevice.shared.orientation = .landscapeLeft
        sleep(3)
        XCTAssertGreaterThan(app.frame.width, app.frame.height)
        XCTAssertEqual(coordinates, "46.8182° N, 8.2275° E")
        add(picture("side"))
        XCTAssertEqual(zoom(), 10, accuracy: 0.06)
    }

    /// E01-REQ-02
    func testTheMapFollowsTheFingers() {
        launch()
        // 100 pt are 0.0687° of longitude at zoom 10.
        drag(from: place(50, 100), to: place(-50, 100))
        XCTAssertEqual(longitude, 8.2275 + 0.0687, accuracy: 0.0014)
        place(-100, 0).tap()
        sleep(1)
        XCTAssertEqual(longitude, 8.2275, accuracy: 0.0014)
        place(100, 0).doubleTap()
        sleep(1)
        XCTAssertEqual(longitude, 8.2275 + 0.0687 / 2, accuracy: 0.0014)
        XCTAssertEqual(zoom(), 11, accuracy: 0.06)

        app.pinch(withScale: 0.5, velocity: -1)
        sleep(1)
        let out = zoom()
        XCTAssertLessThan(out, 10.8)
        // Two fingers that turn: north stays up, so a drag to the side still changes the longitude alone.
        app.rotate(1, withVelocity: 1)
        sleep(1)
        let latitude = coordinates.split(separator: " ")[0]
        drag(from: place(50, 100), to: place(-50, 100))
        XCTAssertEqual(coordinates.split(separator: " ")[0], latitude)
    }

    /// E01-REQ-09: VoiceOver finds the controls that nobody sees. What they do is in PageTests, because these tests
    /// can only touch the screen.
    func testVoiceOverFindsTheZoomControls() {
        launch()
        for name in ["Zoom in", "Zoom out"] {
            XCTAssertTrue(app.buttons[name].exists, name)
            XCTAssertTrue(app.buttons[name].isEnabled, name)
        }
    }

    /// E01-REQ-11
    func testAMinuteInTheBackgroundIsNoPause() {
        launch()
        let number = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Longest pause'")).firstMatch
        sleep(3)
        XCUIDevice.shared.press(.home)
        XCTAssertTrue(app.wait(for: .runningBackground, timeout: 20) || app.state == .runningBackgroundSuspended)
        sleep(60)
        app.activate()
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 20))
        sleep(2)
        let pause = Int(number.label.filter(\.isNumber))!
        XCTAssertLessThan(pause, 10_000)
    }

    /// E01-REQ-12
    func testQuickPanningStaysWithinTheLimits() async throws {
        try await TileServer.setRule(.init(delay: 400))
        launch()
        // For 30 s, and on a slow Mac until there is enough to count.
        let start = Date.now
        var log: [TileServer.Entry] = []
        while Date.now < start + 30 || (log.count <= 60 && Date.now < start + 240) {
            place(150, 150).press(forDuration: 0, thenDragTo: place(-150, 0), withVelocity: .fast, thenHoldForDuration: 0)
            log = try await TileServer.log()
        }
        let together = log.map { one in log.filter { $0.start <= one.start && ($0.end ?? .infinity) > one.start }.count }
        XCTAssertLessThanOrEqual(together.max()!, 20)
        XCTAssertGreaterThan(log.count, 60)
        // The way leads ever further to the south-east, so that every elevation tile is needed once at most.
        let elevation = try await TileServer.elevationLog()
        XCTAssertEqual(Set(elevation.map(\.path)).count, elevation.count)
        XCTAssertGreaterThan(elevation.count, 3)
    }

    /// E01-REQ-32
    func testTheLargestTextCanBeReadInFull() {
        app.launchArguments += ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]
        launch()
        XCTAssertTrue(altitude.waitForExistence(timeout: 20))
        add(picture("largest-text"))
        let coordinates = app.staticTexts["46.8182° N, 8.2275° E"].frame
        let sources = app.buttons["Map information"].frame
        let height = altitude.frame
        for part in [coordinates, sources, height] { XCTAssertTrue(app.frame.contains(part), "\(part)") }
        XCTAssertFalse(coordinates.intersects(sources))
        XCTAssertFalse(sources.intersects(height))
        XCTAssertGreaterThan(coordinates.height, 40)
        app.buttons["Map information"].tap()
        XCTAssertTrue(app.links["OpenStreetMap"].waitForExistence(timeout: 10))
        add(picture("largest-text-card"))
        XCTAssertFalse(app.links["OpenStreetMap"].frame.intersects(altitude.frame))
        // The card scrolls to its last line.
        let last = app.links["Mapterhorn"]
        for _ in 0..<4 { drag(from: place(0, 400), to: place(0, 150)) }
        add(picture("largest-text-card-end"))
        XCTAssertTrue(last.isHittable, "\(last.frame)")
    }

    /// What VoiceOver hears of the height, as one piece.
    private var altitude: XCUIElement {
        app.staticTexts.matching(NSPredicate(format: "label MATCHES 'Altitude \\\\d+ m'")).firstMatch
    }

    /// E01-REQ-16, E01-REQ-21
    func testTheLineOpensTheCardAndATapOutsideClosesIt() {
        launch()
        XCTAssertTrue(altitude.waitForExistence(timeout: 20))
        let line = app.buttons["Map information"]
        let link = app.links["Mapterhorn"]
        line.tap()
        XCTAssertTrue(link.waitForExistence(timeout: 10))
        add(picture("card"))
        for name in ["OpenStreetMap", "OpenTopoMap", "CC-BY-SA"] { XCTAssertTrue(app.links[name].exists, name) }
        XCTAssertFalse(link.frame.intersects(altitude.frame))
        // Right of the last line, still on the card.
        app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: 300, dy: link.frame.maxY + 8)).tap()
        sleep(1)
        XCTAssertTrue(link.exists)
        line.tap()
        XCTAssertTrue(link.waitForNonExistence(timeout: 10))
        line.tap()
        XCTAssertTrue(link.waitForExistence(timeout: 10))
        place(100, 150).tap()
        XCTAssertTrue(link.waitForNonExistence(timeout: 10))
        sleep(1)
        XCTAssertEqual(coordinates, "46.8182° N, 8.2275° E")
    }

    /// The colours of the map at a few places, as the screen shows them.
    private func colours() -> [[UInt8]] {
        let image = XCUIScreen.main.screenshot().image.cgImage!
        let scale = Double(image.width) / app.frame.width
        return [(-120.0, 60.0), (-60, 120), (60, 60), (120, 180)].map { dx, dy in
            let (x, y) = (app.frame.width / 2 + dx, 0.41 * app.frame.height + dy)
            let pixel = image.cropping(to: CGRect(x: (x * scale).rounded(), y: (y * scale).rounded(), width: 1, height: 1))!
            var colour = [UInt8](repeating: 0, count: 4)
            let context = CGContext(
                data: &colour, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4, space: CGColorSpaceCreateDeviceRGB(),
                bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
            context.draw(pixel, in: CGRect(x: 0, y: 0, width: 1, height: 1))
            return colour
        }
    }

    /// E01-REQ-22 to E01-REQ-24, KEEP-1
    func testAfterARestartWithoutNetworkAnAreaSeenBeforeIsThere() async throws {
        // The time of these tiles has run out when they arrive.
        try await TileServer.setRule(.init(headers: ["Cache-Control": "max-age=0"]))
        launch()
        drag(from: place(50, 100), to: place(-50, 60))
        try await tilesArrive()
        XCTAssertTrue(altitude.waitForExistence(timeout: 20))
        // The tests' tiles are darker than what the map shows without one.
        for _ in 0..<20 where colours().contains(where: { $0[0] > 220 }) { sleep(1) }
        let (view, height, map) = (coordinates, altitude.label, colours())
        XCTAssertGreaterThan(Set(map).count, 1)
        leaveAndEnd()
        try await TileServer.reset()
        app.launchArguments.append("--offline")
        app.launch()
        XCTAssertTrue(app.staticTexts[view].waitForExistence(timeout: 60))
        XCTAssertTrue(app.staticTexts["You are offline. Map tiles may be missing."].waitForExistence(timeout: 5))
        XCTAssertTrue(altitude.waitForExistence(timeout: 20))
        XCTAssertEqual(altitude.label, height)
        for _ in 0..<20 where colours() != map { sleep(1) }
        XCTAssertEqual(colours(), map)
        add(picture("offline"))
        app.buttons["Map information"].tap()
        XCTAssertTrue(app.links["Mapterhorn"].waitForExistence(timeout: 10))
        add(picture("offline-card"))
        let requests = try await TileServer.everything().map(\.path)
        XCTAssertEqual(requests, [])
    }

    /// E01-REQ-29, APPLE-3
    func testAfterIOSEndedTheAppTheUserFindsItAsItWas() {
        launch()
        drag(from: place(50, 100), to: place(-50, 60))
        app.buttons["Map information"].tap()
        XCTAssertTrue(app.links["Mapterhorn"].waitForExistence(timeout: 10))
        let view = coordinates
        leaveAndEnd()
        app.launch()
        XCTAssertTrue(app.staticTexts[view].waitForExistence(timeout: 60))
        XCTAssertTrue(app.links["Mapterhorn"].exists)
    }

    /// E01-REQ-28, APPLE-3
    func testAfterTheUserClosedTheAppItStartsWithTheLastView() {
        launch()
        drag(from: place(50, 100), to: place(-50, 60))
        app.buttons["Map information"].tap()
        XCTAssertTrue(app.links["Mapterhorn"].waitForExistence(timeout: 10))
        let view = coordinates
        // Up from the lower edge and hold: the open apps. Then the app's picture up and away.
        let phone = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        func middle(_ y: Double) -> XCUICoordinate { phone.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: y)) }
        middle(0.999).press(forDuration: 0.1, thenDragTo: middle(0.6), withVelocity: .slow, thenHoldForDuration: 1)
        sleep(1)
        add(picture("open-apps"))
        middle(0.5).press(forDuration: 0.05, thenDragTo: middle(0.05), withVelocity: .fast, thenHoldForDuration: 0)
        XCTAssertTrue(app.wait(for: .notRunning, timeout: 20))
        app.launch()
        XCTAssertTrue(app.staticTexts[view].waitForExistence(timeout: 60))
        sleep(1)
        XCTAssertFalse(app.links["Mapterhorn"].exists)
    }

    private func picture(_ name: String) -> XCTAttachment {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        return attachment
    }
}
