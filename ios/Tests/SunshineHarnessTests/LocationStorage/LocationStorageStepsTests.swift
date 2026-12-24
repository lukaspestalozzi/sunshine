import Foundation
import SunshineAgent
import SunshineCore
import SunshinePlatform
import Testing

@testable import SunshineHarness

/// The definitions of STEPS 6.4, 6.5 and 6.14 with the texts that the iOS scenarios write.
@MainActor
@Suite("LocationStorage: the steps", .timeLimit(.minutes(2)))
struct LocationStorageStepsTests {
  static let before: Set<Int> = [25, 26, 27, 28, 33, 34, 35, 36, 37, 38, 39, 41, 203, 257, 258]
  static let checks: Set<Int> = [
    29, 31, 32, 42, 43, 177, 178, 179, 180, 182, 183, 204, 205, 206, 248, 256, 259, 260, 263,
  ]

  /// One step of each text and table that the scenarios have, for the steps with these numbers.
  private func written(_ numbers: Set<Int>, _ book: StepBook) throws -> [StepBook.Call] {
    var seen: Set<String> = []
    return try Repository.features().flatMap(\.scenarios).flatMap(\.steps)
      .filter { seen.insert("\($0.text) \($0.table)").inserted }
      .compactMap { try? book.call($0) }.filter { numbers.contains($0.number) }
  }

  private func launched(_ rig: Rig, _ prepare: (World) async throws -> Void = { _ in }) async throws -> World {
    let world = try rig.world()
    _ = try await rig.device.side.newScenario(ScenarioSeed(name: "a", state: world.state))
    try await prepare(world)
    try await world.launch()
    try await world.settle()
    return world
  }

  @Test("everything that a scenario states before a launch is taken")
  func states() async throws {
    let rig = try Rig()
    let calls = try written(Self.before, rig.runner.book)
    #expect(calls.count > 60)
    for call in calls {
      let world = try rig.world()
      let body = try #require(call.body)
      do {
        try await body(world, rig.device, call.arguments)
      } catch { Issue.record("step \(call.number) \(call.arguments.reading.parameters): \(error)") }
    }
  }

  @Test("a last view at a named place is stored with its coordinates, and any other value as written")
  func lastView() throws {
    let place = try StepValues.position("Lauterbrunnen")
    #expect(Registry.lastView("Lauterbrunnen at map zoom 13") == "\(place.lat)° N, \(place.lon)° E at map zoom 13")
    for written in ["46.6863° N, 7.8632° E at map zoom 12", "unreadable", "Nowhere at map zoom 12"] {
      #expect(Registry.lastView(written) == written)
    }
  }

  /// A check that cannot read its text would say so; what it says of an app without data is that
  /// something is missing.
  @Test("every action and check that a scenario writes is understood")
  func understood() async throws {
    let rig = try Rig()
    let calls = try written(Self.checks, rig.runner.book)
    #expect(calls.count > 40)
    let world = try await launched(rig)
    let missing = [
      "is not shown", "not open", "not receiving", "while the app is closed", "is not stored", "found 0",
      "is not saved", "no running request", "they take 0", "an instant names was not sent",
      "the agent gives no regions",
    ]
    for call in calls {
      let body = try #require(call.body)
      do {
        try await body(world, rig.device, call.arguments)
      } catch let error as StepError {
        #expect(missing.contains { error.description.contains($0) }, "step \(call.number): \(error)")
      } catch let error as SideError {
        let expected: [SideError.Kind] = [.notOnThisDevice, .refused, .noHandler]
        #expect(expected.contains(error.kind), "step \(call.number): \(error)")
      }
    }
  }

  @Test("the seam and the world hold the same access, and an answer closes the dialog")
  func access() async throws {
    let rig = try Rig()
    let world = try await launched(rig)
    for access in LocationAccessState.allCases {
      try await world.setLocationAccess(access)
      #expect(rig.process.agent?.platform.location.access == world.state.location.access)
    }
    #expect(world.state.location.access == .denied)
    for answer in LocationDialogAnswer.allCases {
      try await world.setLocationAccess(.notDecided)
      try await rig.device.side.stub("question")
      #expect(try await rig.device.system.locationDialog() != nil)
      try await world.answerLocationDialog(answer)
      #expect(try await rig.device.system.locationDialog() == nil)
      #expect(world.state.location.isForThisSessionOnly == (answer == .once))
    }
  }

  @Test("data are written before a purge of the caches, once, and none while the app runs")
  func writesOnce() async throws {
    let rig = try Rig()
    let tile = TileOfKind(kind: .map, key: try #require(TileKey("12/2137/1445")))
    let world = try await launched(rig) { world in
      try world.keep(.tile(tile, isNotPublished: false, header: nil, receivedAt: world.now))
      #expect(world.storedData.count == 1)
      try await world.clearCache()
      #expect(world.storedData.isEmpty)
      guard case .storedTile(let stored) = try await rig.device.side.read(.storedTile(tile.kind, tile.key)) else {
        return #expect(Bool(false), "no reading")
      }
      #expect(stored == StoredTileReading(isNotPublished: false, bytes: Servers.whiteTile.count))
    }
    #expect(throws: StepError.self) { try world.keep(.seed(.unreadableSettings)) }
    await #expect(throws: StepError.self) { try await world.clearData() }
    await #expect(throws: SideError.self) { try await rig.device.side.storage(.seed(.unreadableSettings)) }
  }

  @Test("a tile in a gap of the terrain cannot be stored, which fails the scenario")
  func gap() async throws {
    struct Gap: TerrainSource {
      func tile(_ key: TileKey) throws -> (status: Int, body: Data) { (500, Data()) }
    }
    let rig = try Rig()
    let world = try rig.world()
    world.servers.terrain = Gap()
    let tile = TileOfKind(kind: .elevation, key: try #require(TileKey("12/2137/1445")))
    try world.keep(.tile(tile, isNotPublished: false, header: nil, receivedAt: world.now))
    await #expect(throws: StepError.self) { try await world.launch() }
  }

  @Test("the biases of a saved answer are those of the stored answers and of the app's own searches")
  func biases() async throws {
    let rig = try Rig()
    let world = try await launched(rig) { world in
      try world.keep(
        .seed(
          .answer(text: "eiger", lat: 46.7, lon: 7.9, body: Blob(Servers.noPlaces), receivedAt: world.now)))
    }
    #expect(world.storedBiases == [LatLon(lat: 46.7, lon: 7.9)])
    #expect(try await world.hasSavedAnswer(to: "mur") == false)
  }
}
