import XCTest

/// The map and its card.
final class MapUITests: PhoneTestCase {
    private var longitude: Double {
        Double(coordinates.split(separator: " ")[2].dropLast())!
    }

    /// The map zoom, from the way that the coordinates go when a finger moves the map by 100 pt.
    private func zoom() -> Double {
        // Above the panel, which stands higher in a low window.
        let below = app.frame.height < 480 ? 60.0 : 150
        let before = longitude
        drag(from: place(50, below), to: place(-50, below))
        let moved = longitude - before
        drag(from: place(-50, below), to: place(50, below))
        return log2(100 * 360 / (512 * moved))
    }

    /// E01-REQ-01, E01-REQ-08, E01-REQ-30, E01-REQ-34
    func testStartsWithTheAlpsOverviewUprightAndOnItsSide() async throws {
        launch()
        try await TileServer.mapTilesArrive()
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

        // Outwards, because a pinch inwards begins at the corners, where the panel is.
        app.pinch(withScale: 3, velocity: 3)
        sleep(1)
        XCTAssertGreaterThan(zoom(), 11.2)
        // Two fingers that turn: north stays up, so a drag to the side still changes the longitude alone.
        app.rotate(1, withVelocity: 1)
        sleep(1)
        let latitude = coordinates.split(separator: " ")[0]
        drag(from: place(50, 100), to: place(-50, 100))
        XCTAssertEqual(coordinates.split(separator: " ")[0], latitude)
    }

    /// E01-REQ-09, E03-REQ-32: VoiceOver finds the controls that nobody sees. What they do is in PageTests, because these tests
    /// can only touch the screen.
    func testVoiceOverFindsTheZoomControls() {
        launch()
        for name in ["Zoom in", "Zoom out", "Earlier", "Later"] {
            XCTAssertTrue(app.buttons[name].exists, name)
            XCTAssertTrue(app.buttons[name].isEnabled, name)
        }
    }

    /// E01-REQ-11
    func testAMinuteInTheBackgroundIsNoPause() {
        launch()
        control("Settings").tap()
        XCTAssertTrue(control("Timings").waitForExistence(timeout: 10))
        sleep(1)
        control("Timings").tap()
        control("Back").tap()
        let number = control("Longest pause")
        XCTAssertTrue(number.waitForExistence(timeout: 10))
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
        XCTAssertGreaterThan(log.count, 60)
        XCTAssertLessThanOrEqual(together.max() ?? 0, 20)
        // A tile that was dropped may be needed again, but none is asked for twice at the same time (NETW-3).
        let elevation = try await TileServer.elevationLog()
        let twice = elevation.filter { one in
            elevation.contains { $0.path == one.path && $0.start < one.start && ($0.end ?? .infinity) > one.start }
        }
        XCTAssertEqual(twice.map(\.path), [])
        XCTAssertGreaterThan(elevation.count, 3)
    }

    /// E01-REQ-32, E08-REQ-14
    func testTheLargestTextCanBeReadInFull() {
        app.launchArguments += ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]
        launch()
        XCTAssertTrue(altitude.waitForExistence(timeout: 20))
        add(picture("largest-text"))
        let coordinates = app.staticTexts["46.8182° N, 8.2275° E"].frame
        let sources = app.buttons["Map information"].frame
        let (height, steepness) = (altitude.frame, slope.frame)
        for part in [coordinates, sources, height, steepness] { XCTAssertTrue(app.frame.contains(part), "\(part)") }
        XCTAssertFalse(coordinates.intersects(sources))
        for part in [height, steepness] { XCTAssertFalse(sources.intersects(part)) }
        XCTAssertGreaterThan(coordinates.height, 40)
        app.buttons["Map information"].tap()
        XCTAssertTrue(app.links["OpenStreetMap"].waitForExistence(timeout: 10))
        add(picture("largest-text-card"))
        for part in [altitude, slope] { XCTAssertFalse(app.links["OpenStreetMap"].frame.intersects(part.frame)) }
        // The card scrolls to its last line.
        let last = app.links["Mapterhorn"]
        for _ in 0..<6 where !last.isHittable {
            // In the card, which stands at the lower edge. A link that has left it would hand the drag to the map.
            let low = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.85))
            drag(from: low, to: low.withOffset(CGVector(dx: 0, dy: -150)))
        }
        add(picture("largest-text-card-end"))
        XCTAssertTrue(last.isHittable, "\(last.frame)")
        XCTAssertTrue(app.staticTexts["46.8182° N, 8.2275° E"].exists, "The map has moved")
    }

    /// What VoiceOver hears of the height, as one piece.
    private var altitude: XCUIElement {
        app.staticTexts.matching(NSPredicate(format: "label MATCHES 'Altitude \\\\d+ m'")).firstMatch
    }

    /// The slope is a piece of its own (E08-REQ-14).
    private var slope: XCUIElement {
        app.staticTexts.matching(NSPredicate(format: "label MATCHES 'Slope \\\\d+°.*'")).firstMatch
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
        // Farther away than the line to the sun, which moves on, and beside the ski routes of the tests (`hasRoute`).
        colours([(-120.0, 60.0), (-60, 120), (120, 60), (120, 130)])
    }

    /// At places in pt from the crosshair.
    private func colours(_ places: [(Double, Double)]) -> [[UInt8]] {
        let image = XCUIScreen.main.screenshot().image.cgImage!
        let scale = Double(image.width) / app.frame.width
        return places.map { dx, dy in
            let (x, y) = (app.frame.width / 2 + dx, 0.41 * app.frame.height + dy)
            let pixel = image.cropping(to: CGRect(x: (x * scale).rounded(), y: (y * scale).rounded(), width: 1, height: 1))!
            var colour = [UInt8](repeating: 0, count: 4)
            let context = CGContext(
                data: &colour, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4, space: CGColorSpace(name: CGColorSpace.sRGB)!,
                bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
            context.draw(pixel, in: CGRect(x: 0, y: 0, width: 1, height: 1))
            return colour
        }
    }

    /// Whether the tests' ski route (`app/tests/route-tile.ts`) above the crosshair is there at the start. It runs from west to east
    /// through a whole tile.
    private func hasRoute() -> Bool {
        colours(stride(from: -80.0, through: 80, by: 20).map { ($0, -89.0) }).contains { colour in
            // The screen may show a colour a little differently.
            zip(colour, [0, 90, 200]).allSatisfy { abs(Int($0) - $1) < 30 }
        }
    }

    /// E01-REQ-22 to E01-REQ-24, KEEP-1
    func testAfterARestartWithoutNetworkAnAreaSeenBeforeIsThere() async throws {
        // The time of these tiles has run out when they arrive.
        try await TileServer.setRule(.init(headers: ["Cache-Control": "max-age=0"]))
        launch()
        drag(from: place(50, 100), to: place(-50, 60))
        try await TileServer.mapTilesArrive()
        XCTAssertTrue(altitude.waitForExistence(timeout: 20))
        // With the panel's answer, every tile of the place has arrived.
        let period = NSPredicate(format: "label MATCHES '\\\\d\\\\d:\\\\d\\\\d–\\\\d\\\\d:\\\\d\\\\d,?'")
        XCTAssertTrue(app.staticTexts.matching(period).firstMatch.waitForExistence(timeout: 60))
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

    /// E09-REQ-02 to E09-REQ-06, E09-REQ-08, E09-REQ-09, E09-REQ-15, E09-REQ-16, KEEP-1
    func testTheSwissWinterMapAndTheSkiRoutesAreThereAfterARestartWithoutNetwork() async throws {
        launch()
        try await TileServer.mapTilesArrive()
        sleep(1)
        let (start, before) = (coordinates, colours())
        try await TileServer.reset()
        control("Map layers").tap()
        XCTAssertTrue(control("Swiss winter map").waitForExistence(timeout: 10))
        XCTAssertTrue(control("OpenTopoMap").exists)
        sleep(1)
        add(picture("map-layers"))
        control("Swiss winter map").tap()
        // A choice leaves the card open.
        control("Close").tap()
        XCTAssertTrue(control("Swiss winter map").waitForNonExistence(timeout: 10))
        try await TileServer.mapTilesArrive(in: TileServer.winterLog)
        let zooms = try await TileServer.winterLog().map { $0.path.split(separator: "/")[0] }
        XCTAssertEqual(Set(zooms), ["12"])
        let others = try await TileServer.log().map(\.path)
        XCTAssertEqual(others, [])
        // Each of the tests' tiles has a colour of its own.
        for _ in 0..<20 where zip(colours(), before).contains(where: ==) { sleep(1) }
        sleep(1)
        let (view, map) = (coordinates, colours())
        XCTAssertEqual(view, start)
        XCTAssertFalse(zip(map, before).contains(where: ==), "\(map) in place of \(before)")
        add(picture("winter-map"))
        XCTAssertFalse(hasRoute())
        let early = try await TileServer.swisstopoLog().filter(\.isOfSkiRoutes).map(\.path)
        XCTAssertEqual(early, [])
        control("Map layers").tap()
        XCTAssertTrue(control("Ski routes").waitForExistence(timeout: 10))
        control("Ski routes").tap()
        sleep(1)
        add(picture("map-layers-on"))
        control("Close").tap()
        XCTAssertTrue(control("Ski routes").waitForNonExistence(timeout: 10))
        try await TileServer.mapTilesArrive(in: TileServer.swisstopoLog)
        for _ in 0..<20 where !hasRoute() { sleep(1) }
        XCTAssertTrue(hasRoute())
        add(picture("winter-map-routes"))
        leaveAndEnd()
        try await TileServer.reset()
        app.launchArguments.append("--offline")
        app.launch()
        XCTAssertTrue(app.staticTexts[view].waitForExistence(timeout: 60))
        for _ in 0..<20 where colours() != map || !hasRoute() { sleep(1) }
        XCTAssertEqual(colours(), map)
        XCTAssertTrue(hasRoute())
        add(picture("winter-map-offline"))
        let requests = try await TileServer.log() + TileServer.swisstopoLog()
        XCTAssertEqual(requests.map(\.path), [])
    }

    /// E09-REQ-18, E09-REQ-19, REG-4, VIEW-15, VIEW-17
    func testOfflineOpenTopoMapShowsWhereNoTileOfTheWinterMapIsStoredAndMissingSkiRoutesAreNamed() async throws {
        launch()
        try await TileServer.mapTilesArrive()
        sleep(1)
        let map = colours()
        leaveAndEnd()
        // The tests' server can still be reached, and plays the missing network.
        try await TileServer.reset()
        try await TileServer.setRule(.init(path: "jpeg$|^/routes/", status: 500))
        app.launchArguments.append("--offline")
        app.launch()
        XCTAssertTrue(control("Map layers").waitForExistence(timeout: 60))
        control("Map layers").tap()
        XCTAssertTrue(control("Swiss winter map").waitForExistence(timeout: 10))
        control("Swiss winter map").tap()
        control("Close").tap()
        XCTAssertTrue(control("Swiss winter map").waitForNonExistence(timeout: 10))
        // From here on, the page shows the winter map.
        try await TileServer.mapTilesArrive(in: TileServer.winterLog)
        for _ in 0..<20 where colours() != map { sleep(1) }
        XCTAssertEqual(colours(), map)
        add(picture("winter-map-missing"))
        let notice = app.staticTexts["Ski routes unavailable"]
        XCTAssertFalse(notice.exists)
        control("Map layers").tap()
        XCTAssertTrue(control("Ski routes").waitForExistence(timeout: 10))
        control("Ski routes").tap()
        control("Close").tap()
        XCTAssertTrue(notice.waitForExistence(timeout: 10))
        XCTAssertFalse(hasRoute())
        add(picture("routes-missing"))
        let requests = try await TileServer.log().map(\.path)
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
        // With another app beside it, the picture isn't in the middle.
        let ofSunshine = NSPredicate(format: "identifier BEGINSWITH 'card:com.sunshine.app'")
        let card = phone.descendants(matching: .any).matching(ofSunshine).firstMatch
        XCTAssertTrue(card.waitForExistence(timeout: 10))
        let start = middle(0.5).withOffset(CGVector(dx: max(0, card.frame.minX + 40 - phone.frame.width / 2), dy: 0))
        let up = CGVector(dx: 0, dy: -0.45 * phone.frame.height)
        start.press(forDuration: 0.05, thenDragTo: start.withOffset(up), withVelocity: .fast, thenHoldForDuration: 0)
        XCTAssertTrue(app.wait(for: .notRunning, timeout: 20))
        app.launch()
        XCTAssertTrue(app.staticTexts[view].waitForExistence(timeout: 60))
        sleep(1)
        XCTAssertFalse(app.links["Mapterhorn"].exists)
        // From then on iOS gives no sign of its own when a start is a return.
        app.buttons["Map information"].tap()
        XCTAssertTrue(app.links["Mapterhorn"].waitForExistence(timeout: 10))
        leaveAndEnd()
        app.launch()
        XCTAssertTrue(app.links["Mapterhorn"].waitForExistence(timeout: 60))
    }
}
