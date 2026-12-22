import CWebPEncoder
import Foundation
import SunshineCore
import SunshineData
import SunshinePlatform
import Testing

@testable import SunshineEngine

/// The data layer and the engine's first services over a fake platform with real threads, where a
/// computation waits for its tiles.
@MainActor
final class EngineRig {
  let fake: FakePlatform
  let tiles: TileStore
  let scheduler: Scheduler
  let connectivity: Connectivity
  let elevation: ElevationStore
  let compute: Compute
  let altitude: PointAltitude
  private var bodies: [Int: Data] = [:]

  /// `memoryLimit`: the bytes of the elevation tiles in memory where no view needs more.
  init(cores: Int = 4, memoryLimit: Int64 = 256 << 20) throws {
    fake = FakePlatform(threads: ThreadTasks(cores: cores))
    tiles = TileStore(platform: fake.platform, database: try fake.storage.database("tiles.sqlite"))
    scheduler = Scheduler(platform: fake.platform)
    connectivity = Connectivity(platform: fake.platform)
    elevation = ElevationStore(
      platform: fake.platform, tiles: tiles, scheduler: scheduler, connectivity: connectivity, memoryLimit: memoryLimit)
    compute = Compute(platform: fake.platform)
    altitude = PointAltitude(platform: fake.platform, compute: compute, elevation: elevation)
  }

  /// Answers every open request until none is left: with the height of its tile, or with a status.
  func answer(_ height: (TileKey) -> Int? = { _ in 500 }, status: Int = 500) async {
    await fake.settled()
    while let call = fake.http.open.first {
      let key = TileKey(call.request.url.dropLast(5).split(separator: "/").suffix(3).joined(separator: "/"))
      if let height = key.flatMap(height) {
        let body = bodies[height] ?? Self.tile(height)
        bodies[height] = body
        call.answer(headers: ["Cache-Control": "max-age=86400"], body: body)
      } else {
        call.answer(status)
      }
      await fake.settled()
    }
  }

  var requests: [String] { fake.http.calls.map { String($0.request.url.split(separator: "/", maxSplits: 2)[2]) } }

  /// An elevation tile of one height.
  nonisolated static func tile(_ height: Int, side: Int = 512) -> Data {
    let value = height + 32768
    let rgb = [UInt8]((0..<side * side).flatMap { _ in [UInt8(value >> 8), UInt8(value & 0xFF), 0] })
    var output: UnsafeMutablePointer<UInt8>?
    let size = WebPEncodeLosslessRGB(rgb, Int32(side), Int32(side), Int32(side * 3), &output)
    defer { WebPFree(output) }
    return Data(bytes: output!, count: size)
  }
}

/// INFO-1, NETW-8 and STATE-1.
@MainActor
struct PointAltitudeTests {
  private static let interlaken = LatLon(lat: 46.6863, lon: 7.8632)
  /// In the next tile to the north-east.
  private static let beside = LatLon(lat: 46.8863, lon: 8.0632)

  @Test func theAltitudeIsAwaitedAndThenKnown() async throws {
    let rig = try EngineRig()
    var told: [Loadable<Double>] = []
    rig.altitude.observe { [weak rig] in if let rig { told.append(rig.altitude.altitude) } }
    #expect(rig.altitude.altitude == .unknown)
    rig.altitude.moved(to: Self.interlaken)
    #expect(rig.altitude.altitude == .loading)
    await rig.answer()
    #expect(rig.altitude.altitude == .known(500))
    #expect(told == [.loading, .known(500)])
    #expect(rig.requests == ["12/2137/1445.webp"])
    // The same place again changes nothing.
    rig.altitude.moved(to: Self.interlaken)
    #expect(told.count == 2)
  }

  @Test func withTheTilesInMemoryItFollowsAtOnce() async throws {
    let rig = try EngineRig()
    let there = altitudeTiles(at: Self.beside)
    #expect(there != altitudeTiles(at: Self.interlaken))
    let height = { (key: TileKey) in there.contains(key) ? 800 : 500 }
    rig.altitude.moved(to: Self.interlaken)
    await rig.answer(height)
    // Inside the tile, and back in it after another one.
    rig.altitude.moved(to: LatLon(lat: 46.69, lon: 7.87))
    #expect(rig.altitude.altitude == .known(500))
    rig.altitude.moved(to: Self.beside)
    #expect(rig.altitude.altitude == .loading)
    await rig.answer(height)
    #expect(rig.altitude.altitude == .known(800))
    rig.altitude.moved(to: Self.interlaken)
    #expect(rig.altitude.altitude == .known(500))
    #expect(rig.requests.count == 2)
  }

  @Test func onlyTheLastPlaceOfAMovementCounts() async throws {
    let rig = try EngineRig()
    rig.altitude.moved(to: Self.interlaken)
    await rig.fake.settled()
    rig.altitude.moved(to: Self.beside)
    let there = altitudeTiles(at: Self.beside)
    await rig.answer { there.contains($0) ? 800 : 500 }
    #expect(rig.altitude.altitude == .known(800))
  }

  /// NETW-4: a waiting request that is no longer needed is dropped unsent.
  @Test func theTilesOfThePlacesPassedByAreNotAskedForAnyMore() async throws {
    let rig = try EngineRig()
    let tileWidth = 360.0 / 4096
    for n in 0..<12 {
      rig.altitude.moved(to: LatLon(lat: Self.interlaken.lat, lon: Self.interlaken.lon + Double(n) * tileWidth))
      await rig.fake.settled()
    }
    #expect(rig.requests.count == 5)
    await rig.answer()
    #expect(rig.altitude.altitude == .known(500))
    // Those that were sent on the way, and the last one.
    #expect(rig.requests.map { $0.dropLast(10) } == (2137...2141).map { "12/\($0)" } + ["12/2148"])
  }

  @Test func backInAKnownTileTheWaitingOnesAreDropped() async throws {
    let rig = try EngineRig()
    rig.altitude.moved(to: Self.interlaken)
    await rig.answer()
    let tileWidth = 360.0 / 4096
    for n in 1..<12 {
      rig.altitude.moved(to: LatLon(lat: Self.interlaken.lat, lon: Self.interlaken.lon + Double(n) * tileWidth))
      await rig.fake.settled()
    }
    rig.altitude.moved(to: Self.interlaken)
    await rig.answer()
    #expect(rig.altitude.altitude == .known(500))
    #expect(rig.requests.count == 1 + 5)
  }

  @Test func backInAKnownTileTheOtherOneIsNotAwaitedAnyMore() async throws {
    let rig = try EngineRig()
    rig.altitude.moved(to: Self.interlaken)
    await rig.answer()
    rig.altitude.moved(to: Self.beside)
    await rig.fake.settled()
    rig.altitude.moved(to: Self.interlaken)
    #expect(rig.altitude.altitude == .known(500))
    await rig.answer { _ in 800 }
    #expect(rig.altitude.altitude == .known(500))
  }

  @Test func aFailedTileIsAskedForAgainAtAnotherPlaceOrWhenTheNetworkReturns() async throws {
    let rig = try EngineRig()
    rig.altitude.moved(to: Self.interlaken)
    rig.altitude.rested(at: Self.interlaken)
    await rig.answer { _ in nil }
    #expect(rig.altitude.altitude == .unknown)
    // At rest at the same place, and on the way in the same tile: no loop.
    rig.altitude.rested(at: Self.interlaken)
    let near = LatLon(lat: 46.687, lon: 7.8632)
    rig.altitude.moved(to: near)
    await rig.answer { _ in nil }
    #expect(rig.altitude.altitude == .unknown)
    #expect(rig.requests.count == 1)
    rig.altitude.rested(at: near)
    await rig.answer { _ in nil }
    #expect(rig.requests.count == 2)
    rig.altitude.networkReturned()
    #expect(rig.altitude.altitude == .loading)
    await rig.answer()
    #expect(rig.altitude.altitude == .known(500))
    #expect(rig.requests.count == 3)
    // A known altitude needs no network.
    rig.altitude.networkReturned()
    await rig.fake.settled()
    #expect(rig.altitude.altitude == .known(500))
    #expect(rig.requests.count == 3)
  }

  @Test func whereNothingIsPublishedIsTheSea() async throws {
    let rig = try EngineRig()
    rig.altitude.moved(to: LatLon(lat: 43, lon: 5))
    await rig.answer({ _ in nil }, status: 404)
    #expect(rig.altitude.altitude == .known(0))
  }

  @Test func theAppsEndGivesNothingMore() async throws {
    let rig = try EngineRig()
    rig.altitude.moved(to: Self.interlaken)
    await rig.fake.settled()
    rig.altitude.shutDown()
    await rig.answer()
    #expect(rig.altitude.altitude == .loading)
  }
}

/// `ElevationStore.read`, by which the altitude waits without a thread.
@MainActor
struct ElevationReadTests {
  private let keys = [TileKey(z: 12, x: 2137, y: 1445), TileKey(z: 12, x: 2138, y: 1445)]

  @Test func theTilesComeTogetherOrAtOnce() async throws {
    let rig = try EngineRig()
    var given: [Int] = []
    rig.elevation.read(keys, for: .altitude) { given.append($0.count) }
    await rig.fake.settled()
    #expect(rig.fake.http.open.count == 2 && given.isEmpty)
    rig.fake.http.open[0].answer(body: EngineRig.tile(500))
    await rig.fake.settled()
    #expect(given.isEmpty)
    await rig.answer()
    #expect(given == [2])
    rig.elevation.read([keys[0]], for: .horizon) { given.append($0.count) }
    #expect(given == [2, 1])
  }

  @Test func aNewerReadAndAnotherNeedReplaceTheOneBefore() async throws {
    let rig = try EngineRig()
    var given: [String] = []
    rig.elevation.read(keys, for: .altitude) { _ in given.append("first") }
    rig.elevation.read([keys[1]], for: .altitude) { _ in given.append("second") }
    rig.elevation.read([keys[1]], for: .horizon) { _ in given.append("horizon") }
    rig.elevation.needChanged(.horizon)
    await rig.answer()
    #expect(given == ["second"])
  }
}
