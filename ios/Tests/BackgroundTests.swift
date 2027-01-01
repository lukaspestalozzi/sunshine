import XCTest

@testable import Sunshine

/// In the place of iOS, which gives a simulator no tasks for the background.
@MainActor
final class MadeUpScheduler: BackgroundScheduler {
    private(set) var questions = 0
    private var begun: (any BackgroundTask) -> Void = { _ in }

    func ask(begun: @escaping @MainActor (any BackgroundTask) -> Void) {
        questions += 1
        self.begun = begun
    }

    func begin() -> MadeUpTask {
        let task = MadeUpTask()
        begun(task)
        return task
    }
}

@MainActor
final class MadeUpTask: BackgroundTask {
    var ended: () -> Void = {}
    private(set) var isFinished = false
    /// What it showed, without repetitions.
    private(set) var percents: [Int] = []

    func show(_ done: Int, of all: Int) {
        let percent = 100 * done / all
        if percents.last != percent { percents.append(percent) }
    }

    func finish() { isFinished = true }
}

/// The download while the app is in the background, with tasks that the tests make up (E07-REQ-24, REG-5, APPLE-3).
@MainActor
final class BackgroundTests: XCTestCase {
    private var scheduler: MadeUpScheduler!
    private var regions: Regions!
    private var background: Background!

    override func setUp() async throws {
        // The app that carries the tests must ask for no tiles of its own.
        _ = try await emptyScreen()
        try await TileServer.reset()
        scheduler = MadeUpScheduler()
        let folder = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        var loaders: [Server: Loader] = [:]
        for server in Server.allCases {
            let store = TileStore(folder.appending(path: "\(server.rawValue).db"), limitBytes: 1 << 30)
            loaders[server] = KeptTiles(Gate(userAgent: "Tests", limits: server.limits), server: server, store: store) { true }.loader
        }
        let winter = loaders.removeValue(forKey: .winter)!
        regions = Regions(
            folder.appending(path: "regions/regions.json"), loaders, winter: winter, isOnline: { true }, isStorageLow: { false })
        background = Background(regions, scheduler)
        regions.changed = { [background] in background!.look() }
        background.comeToFront()
    }

    override func tearDown() async throws {
        regions.isPaused = true
    }

    /// A region of so many map tiles.
    private func add(_ id: Int, _ count: Int) {
        regions.add(
            NewRegion(id: id, text: "", ranges: [NewRange(source: .map, z: 10 + id, west: 1, north: 1, east: count, south: 1)]))
    }

    private var states: [String] {
        struct Content: Decodable {
            struct Region: Decodable { let state: String }
            let regions: [Region]
        }
        return try! JSONDecoder().decode(Content.self, from: Data(regions.content.utf8)).regions.map(\.state)
    }

    private func requests() async throws -> Int { try await TileServer.log().count }

    func testATaskLetsTheDownloadGoOnInTheBackground() async throws {
        try await Task.sleep(for: .seconds(1))
        XCTAssertEqual(scheduler.questions, 0, "Nothing is to do yet")
        add(1, 8)
        add(2, 8)
        try await eventually("the question") { scheduler.questions == 1 }
        let task = scheduler.begin()
        background.goToBackground()
        try await eventually("the end") { states == ["complete", "complete"] }
        try await eventually("the end of the task") { task.isFinished }
        XCTAssertEqual(task.percents, task.percents.sorted())
        XCTAssertGreaterThan(task.percents.count, 5)
        XCTAssertEqual(scheduler.questions, 1)
        // Another region needs another task.
        background.comeToFront()
        add(3, 2)
        try await eventually("the second question") { scheduler.questions == 2 }
    }

    func testWithoutATaskTheDownloadWaitsForTheApp() async throws {
        add(1, 20)
        try await eventually("the question") { scheduler.questions == 1 }
        try await eventually("some tiles") { try await requests() >= 3 }
        background.goToBackground()
        XCTAssertEqual(states, ["paused"])
        // A request that began just before the pause can still be on its way to the server.
        var before = try await requests()
        for _ in 0..<60 {
            try await Task.sleep(for: .milliseconds(500))
            let now = try await requests()
            if now == before { break }
            before = now
        }
        try await Task.sleep(for: .seconds(2))
        let after = try await requests()
        XCTAssertEqual(after, before)
        XCTAssertEqual(states, ["paused"])
        background.comeToFront()
        XCTAssertEqual(states, ["downloading"])
        XCTAssertEqual(scheduler.questions, 2, "It tries again")
        try await eventually("the end") { states == ["complete"] }
        // Only what was on its way was asked for again.
        let all = try await requests()
        XCTAssertTrue((20...22).contains(all), "\(all)")
    }

    /// iOS or the user ends the task.
    func testAnEndedTaskPausesTheDownloadInTheBackgroundOnly() async throws {
        add(1, 30)
        try await eventually("the question") { scheduler.questions == 1 }
        scheduler.begin().ended()
        XCTAssertEqual(states, ["downloading"], "The app is open")
        background.goToBackground()
        XCTAssertEqual(states, ["paused"])
        // iOS had no room before.
        background.comeToFront()
        background.goToBackground()
        let late = scheduler.begin()
        XCTAssertEqual(states, ["downloading"])
        late.ended()
        XCTAssertEqual(states, ["paused"])
        XCTAssertFalse(late.isFinished)
    }
}
