import XCTest

/// TEMPORARY: starts the app many times and looks whether the map asks for tiles.
@MainActor
final class DiagTests: XCTestCase {
    private let app = XCUIApplication()

    private func drag() {
        let size = app.frame.size
        let place = { (dx: Double, dy: Double) in
            self.app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: size.width / 2 + dx, dy: 0.41 * size.height + dy))
        }
        place(150, 150).press(forDuration: 0, thenDragTo: place(-150, 0), withVelocity: .fast, thenHoldForDuration: 0)
    }

    private func texts() -> [String] {
        app.staticTexts.allElementsBoundByIndex.map(\.label) + app.buttons.allElementsBoundByIndex.map(\.label)
    }

    private func picture(_ name: String) {
        let picture = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        picture.name = name
        picture.lifetime = .keepAlways
        add(picture)
    }

    func testStarts() async throws {
        continueAfterFailure = true
        let end = Date.now + 20 * 60
        var start = 0
        var dead = 0
        while Date.now < end {
            start += 1
            try await TileServer.reset()
            try await TileServer.setRule(.init(delay: 400))
            app.launchArguments = ["--fresh"]
            app.launch()
            let isThere = app.staticTexts["46.8182° N, 8.2275° E"].waitForExistence(timeout: 60)
            for _ in 0..<4 { drag() }
            sleep(1)
            var log = try await TileServer.log()
            var elevation = try await TileServer.elevationLog()
            print("DIAG start", start, Date.now, "page", isThere, "map", log.count, "elevation", elevation.count)
            if let late = texts().first(where: { $0.hasPrefix("DIAG") }) {
                print("DIAG the style came late in start", start, "map", log.count, late)
                picture("style-late-\(start)")
            }
            if log.isEmpty {
                sleep(20)
                log = try await TileServer.log()
                elevation = try await TileServer.elevationLog()
                print("DIAG late", start, Date.now, "map", log.count, "elevation", elevation.count, texts())
                picture("late-\(start)")
                if log.isEmpty {
                    dead += 1
                    drag()
                    sleep(2)
                    print("DIAG dead", start, Date.now, texts())
                    XCUIDevice.shared.press(.home)
                    sleep(3)
                    app.activate()
                    sleep(8)
                    log = try await TileServer.log()
                    print("DIAG after return", start, Date.now, "map", log.count, texts())
                    picture("return-\(start)")
                }
            }
            // As in the tests, a third of the starts follow a time in the background.
            if start % 3 == 0 {
                XCUIDevice.shared.press(.home)
                sleep(4)
                app.activate()
                sleep(2)
            }
        }
        print("DIAG end", start, "starts", dead, "dead")
        XCTAssertEqual(dead, 0)
    }
}
