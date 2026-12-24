import SunshineCore
import SunshineData
import SunshinePlatform
import Testing

@testable import SunshineEngine

/// Design D4.3: a need's newer job replaces the older one, nothing goes on for a need that is gone, and
/// what is selected comes first.
@MainActor
struct ComputeTests {
  private let fake = FakePlatform()

  @Test func aNewerJobOfTheSameNeedAndLaneReplacesTheOneBefore() {
    let compute = Compute(platform: fake.platform)
    var ended: [String] = []
    let run = { (name: String, need: NeedID, lane: Lane, replacing: Bool) in
      _ = compute.run(name, for: need, lane, replacing: replacing, { _ in name }, then: { ended.append($0) })
    }
    run("first", .overlay, .selected, true)
    run("another need", .horizon, .selected, true)
    run("another lane", .overlay, .background, true)
    run("second", .overlay, .selected, true)
    run("beside it", .overlay, .selected, false)
    fake.settle()
    #expect(Set(ended) == ["another need", "another lane", "second", "beside it"])
  }

  @Test func selectedJobsRunBeforeThoseInTheBackground() async {
    let threads = ThreadTasks(cores: 2)
    let fake = FakePlatform(threads: threads)
    let compute = Compute(platform: fake.platform)
    let order = Guarded([String]())
    // One compute thread, and a job that holds it until every other one waits.
    #expect(compute.threads == 1)
    let isHeld = Guarded(true)
    _ = compute.run(
      "holds the thread", for: .agreement, .selected, { _ in while isHeld.with({ $0 }) {} }, then: { _ in })
    for (name, lane) in [("a", Lane.background), ("b", .background), ("c", .selected)] {
      _ = compute.run(
        name, for: .overlay, lane, replacing: false, { _ in order.with { $0.append(name) } }, then: { _ in })
    }
    isHeld.with { $0 = false }
    await fake.settled()
    #expect(order.with { $0 } == ["c", "a", "b"])
  }

  @Test func nothingIsGivenToANeedThatIsGone() {
    let compute = Compute(platform: fake.platform)
    var ended: [String] = []
    for need in [NeedID.overlay, .horizon] {
      for lane in Lane.allCases {
        _ = compute.run("job", for: need, lane, { _ in need.name }, then: { ended.append($0) })
      }
    }
    compute.drop(.overlay)
    fake.settle()
    #expect(ended == ["horizon", "horizon"])
  }

  @Test func aJobSeesThatItWasCancelled() async {
    let fake = FakePlatform(threads: ThreadTasks(cores: 4))
    let compute = Compute(platform: fake.platform)
    let saw = Guarded(false)
    let hasBegun = Guarded(false)
    let job = compute.run(
      "job", for: .overlay, .selected,
      { flag in
        hasBegun.with { $0 = true }
        while !flag.isCancelled {}
        saw.with { $0 = true }
      }, then: { Issue.record("a cancelled job gave a result") })
    while !hasBegun.with({ $0 }) { await Task.yield() }
    job.cancel()
    await fake.settled()
    #expect(saw.with { $0 })
  }

  @Test func theAppsEndCancelsEveryJobAndLetsNoNewOneBegin() {
    let compute = Compute(platform: fake.platform)
    var ended = 0
    _ = compute.run("before", for: .overlay, .selected, { _ in 1 }, then: { ended += $0 })
    compute.shutDown()
    _ = compute.run("after", for: .overlay, .selected, { _ in 1 }, then: { ended += $0 })
    fake.settle()
    #expect(ended == 0)
  }

  @Test func thePartsOfAComputationComeTogetherInTheirOrder() async {
    let fake = FakePlatform(threads: ThreadTasks(cores: 4))
    let compute = Compute(platform: fake.platform)
    var all: [[Int]] = []
    _ = compute.runParts(
      "squares", for: .horizon, .selected, [1, 2, 3, 4, 5], { n, _ in n * n }, then: { all.append($0) })
    await fake.settled()
    #expect(all == [[1, 4, 9, 16, 25]])
    // A newer computation of the need replaces every part.
    _ = compute.runParts("old", for: .horizon, .selected, [1, 2, 3], { n, _ in n }, then: { all.append($0) })
    _ = compute.runParts("new", for: .horizon, .selected, [7, 8], { n, _ in n }, then: { all.append($0) })
    await fake.settled()
    #expect(all == [[1, 4, 9, 16, 25], [7, 8]])
  }

  @Test("the horizon in parts is that of one job", arguments: [2, 4, 5])
  func horizonInParts(cores: Int) async throws {
    let terrain = Hills()
    let p = LatLon(lat: 46.5935, lon: 7.9091)
    let whole = try #require(traceHorizon(at: p, terrain, towards: nil, cancel: .never))
    let fake = FakePlatform(threads: ThreadTasks(cores: cores))
    let compute = Compute(platform: fake.platform)
    var found: Horizon?
    _ = compute.traceHorizon(at: p, terrain, for: .horizon, .selected) { found = $0 }
    await fake.settled()
    #expect(found == whole)
    // Bounds that differ stay so where a tile is missing.
    let holes = Hills(isMissing: { $0.z == 12 })
    let bounds = try #require(traceHorizon(at: p, holes, towards: nil, cancel: .never))
    #expect(bounds.upper != nil)
    _ = compute.traceHorizon(at: p, holes, for: .horizon, .selected) { found = $0 }
    await fake.settled()
    #expect(found == bounds)
  }

  @Test func withoutAGroundHeightThereIsNoHorizon() async {
    let fake = FakePlatform(threads: ThreadTasks(cores: 4))
    let compute = Compute(platform: fake.platform)
    var found: [Horizon?] = []
    _ = compute.traceHorizon(at: LatLon(lat: 46, lon: 8), Hills(isMissing: { _ in true }), for: .horizon, .selected) {
      found.append($0)
    }
    await fake.settled()
    #expect(found == [nil])
  }
}

/// A terrain whose tiles are each a plain of their own height.
final class Hills: TerrainReader {
  private let isMissing: @Sendable (TileKey) -> Bool

  init(isMissing: @escaping @Sendable (TileKey) -> Bool = { _ in false }) { self.isMissing = isMissing }

  func heights(_ key: TileKey) -> TileHeights {
    if isMissing(key) { return .unavailable }
    let height = Float((key.x * 7 + key.y * 13) % 5 * 400)
    return .tile(ElevationTile(key: key, heights: [Float](repeating: height, count: 512 * 512)))
  }
  func want(_ keys: [TileKey]) {}
}
