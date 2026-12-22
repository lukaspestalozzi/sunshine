import SunshineCore
import SunshineData
import SunshinePlatform
import Testing

@testable import SunshineEngine

/// The works of STEPS 6.16 and the numbers of the debug box.
@MainActor
struct WorksTests {
  private let rig: EngineRig
  private let stats: Stats
  private let works: Works

  init() throws {
    rig = try EngineRig()
    let (platform, compute, elevation) = (rig.fake.platform, rig.compute, rig.elevation)
    stats = Stats(elevation: elevation)
    let point = PointEngine(
      platform: platform, compute: compute, elevation: elevation, overrides: Overrides(platform: platform),
      altitude: rig.altitude, stats: stats)
    let overlay = OverlayEngine(
      platform: platform, compute: compute, elevation: elevation, connectivity: rig.connectivity, stats: stats)
    works = Works(platform: platform, compute: compute, elevation: elevation, point: point, overlay: overlay)
  }

  private var view: TimedView {
    let at = Instant(ms: 1_766_314_800_000)
    let area = OverlayArea(centre: LatLon(lat: 46.6863, lon: 7.8632), mapZoom: 12, widthPt: 400, heightPt: 850)
    return TimedView(
      area: area, day: day(of: CivilDate(year: 2025, month: 12, day: 21), in: FixedZone()), selected: at,
      resolution: .normal)
  }

  /// Few cells and 24 steps.
  private var smallView: TimedView {
    var small = view
    (small.area.widthPt, small.area.heightPt) = (200, 160)
    small.resolution = Resolution(cellPt: 8, stepMinutes: 60)
    return small
  }

  private func run(_ work: Work, small: Bool = false, _ height: (TileKey) -> Int? = { _ in 500 }) async -> [WorkResult]
  {
    var results: [WorkResult] = []
    works.run(work, view: small ? smallView : view) { results.append($0) }
    #expect(works.last == nil)
    await rig.answer(height)
    return results
  }

  private func duration(_ result: WorkResult?) -> (ms: Double, coldTiles: Int)? {
    if case .done(let ms, let tiles)? = result { (ms, tiles) } else { nil }
  }

  @Test func theAltitudeReadsItsTileOnceColdAndThenFromMemory() async throws {
    let cold = try #require(duration(await run(.altitude).first))
    #expect(cold.ms > 0 && cold.coldTiles == 1)
    #expect(works.last?.tiles == [TileKey(z: 12, x: 2137, y: 1445)])
    let warm = try #require(duration(await run(.altitude).first))
    #expect(warm.coldTiles == 0)
    #expect(works.last?.tiles.count == 1)
    #expect(rig.requests.count == 1)
    // The waits for the tile are not part of the warm run.
    #expect(warm.ms < 1000)
  }

  @Test func afterForgettingARunIsColdAgain() async throws {
    _ = await run(.altitude)
    works.forget()
    #expect(works.last == nil)
    #expect(stats.tiles.memoryBytes == 0)
    let again = try #require(duration(await run(.altitude).first))
    // From the storage: the network is not needed for a tile that is fresh.
    #expect(again.coldTiles == 1)
    #expect(rig.requests.count == 1)
  }

  @Test func aTileThatFailsIsNotAskedForInEveryRun() async throws {
    for _ in 1...2 {
      let result = try #require(duration(await run(.altitude, { _ in nil }).first))
      #expect(result.coldTiles == 0)
      #expect(works.last?.tiles.count == 1)
    }
    #expect(rig.requests.count == 1)
    works.forget()
    _ = await run(.altitude, { _ in nil })
    #expect(rig.requests.count == 2)
  }

  @Test func theSunNeedsNoTile() async throws {
    let result = try #require(duration(await run(.sunPosition).first))
    #expect(result.ms > 0 && result.coldTiles == 0)
    #expect(works.last?.tiles == [])
    #expect(rig.requests.isEmpty)
  }

  @Test func theHorizonCountsEveryTileThatItReads() async throws {
    let cold = try #require(duration(await run(.horizon).first))
    let tiles = try #require(works.last?.tiles)
    #expect(cold.coldTiles == tiles.count)
    #expect(Set(tiles).count == tiles.count && tiles.count > 1)
    #expect(Set(rig.requests).count == tiles.count && rig.requests.count == tiles.count)
    let warm = try #require(duration(await run(.horizon).first))
    #expect(warm.coldTiles == 0 && warm.ms > 0)
    #expect(works.last?.tiles == tiles)
  }

  /// The horizon that they are computed from counts for the tiles, and not for the time.
  @Test func theSunPeriodsComeFromAComputedHorizon() async throws {
    let cold = try #require(duration(await run(.sunPeriods).first))
    #expect(cold.ms > 0 && cold.coldTiles > 1)
    let warm = try #require(duration(await run(.sunPeriods).first))
    #expect(warm.ms > 0 && warm.coldTiles == 0)
  }

  @Test func theOverlayReadsItsTilesOnceAndComputesNoOtherStep() async throws {
    let cold = try #require(duration(await run(.overlay, small: true).first))
    let tiles = try #require(works.last?.tiles)
    #expect(cold.coldTiles == tiles.count && !tiles.isEmpty && Set(rig.requests).count == tiles.count)
    let warm = try #require(duration(await run(.overlay, small: true).first))
    #expect(warm.coldTiles == 0 && warm.ms > 0 && works.last?.tiles == tiles)
    #expect(stepsStarted == 2)
  }

  @Test func aDayComputesEveryStepInEachRunAndAfterAPanTakesOverWhatItHas() async throws {
    #expect(duration(await run(.freshDay, small: true).first) != nil)
    #expect(stepsStarted == 24)
    #expect(duration(await run(.freshDayAfterPan, small: true).first) != nil)
    #expect(stepsStarted == 2 * 24)
    // The day before the pan, and the day after it.
    #expect(duration(await run(.dayAfterPan, small: true).first) != nil)
    #expect(stepsStarted == 4 * 24)
  }

  private var stepsStarted: Int { rig.fake.hook.computations.count { $0.phase == .started } }

  @Test func theDebugBoxHearsOfNewDurationsAndReadsTheTilesBySource() async throws {
    var told = 0
    stats.observe { told += 1 }
    stats.timings.horizon = 12
    stats.timings.horizon = 12
    #expect(told == 1)
    rig.altitude.moved(to: view.area.centre)
    await rig.answer()
    #expect(stats.tiles.byNeed[.altitude] == SourceCounts(network: 1))
  }

  @Test func theStatedHorizonAndSunComeFromTheHookAlone() {
    let hook = rig.fake.hook
    let here = LatLon(lat: 46, lon: 8)
    #expect(Overrides(platform: rig.fake.platform).horizon(at: here) == nil)
    let stated = StatedHorizon(lower: [Float](repeating: 5, count: Horizon.azimuths), upper: nil)
    hook.stateHorizon { $0 == here ? stated : nil }
    hook.stateSun(StatedSun(azimuth: 180, geometricElevation: 20))
    let overrides = Overrides(platform: rig.fake.platform)
    #expect(overrides.horizon(at: here) == stated)
    #expect(overrides.horizon(at: LatLon(lat: 47, lon: 8)) == nil)
    #expect(overrides.sun == StatedSun(azimuth: 180, geometricElevation: 20))
  }
}
