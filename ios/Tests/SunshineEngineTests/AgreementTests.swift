import Foundation
import SunshineCore
import SunshineData
import SunshinePlatform
import Testing

@testable import SunshineEngine

/// The agreement check (CFG-4, OVL-4).
@MainActor
struct AgreementTests {
  private let rig: EngineRig
  private let agreement: Agreement
  private let overlay: OverlayEngine
  private nonisolated static let interlaken = LatLon(lat: 46.6863, lon: 7.8632)
  /// 21 December 2025, 12:00 and 23:00 in Switzerland.
  private nonisolated static let noon = Instant(ms: 1_766_314_800_000)
  private nonisolated static let night = Instant(ms: 1_766_354_400_000)

  init() throws {
    rig = try EngineRig()
    let (platform, compute, elevation) = (rig.fake.platform, rig.compute, rig.elevation)
    overlay = OverlayEngine(
      platform: platform, compute: compute, elevation: elevation, connectivity: rig.connectivity,
      stats: Stats(elevation: elevation))
    agreement = Agreement(platform: platform, compute: compute, elevation: elevation, overlay: overlay)
  }

  /// Ridges from west to east, 600 m high and 2.2 km apart: at noon a part of each valley is in shade.
  private final class Ridges: StatedTerrain {
    func groundHeight(_ p: LatLon, demZoom: Int) -> Double? { 500 + 600 * abs(sin(p.lat * 157)) }
    func heights(_ key: TileKey) -> TileHeights { .unavailable }
    func want(_ keys: [TileKey]) {}
  }

  private nonisolated static func grid(side: Double, cellPt: Double = 4) -> OverlayGrid {
    OverlayGrid(centre: interlaken, mapZoom: 12, widthPt: side, heightPt: side, cellPt: cellPt)
  }

  private nonisolated static func image(
    _ grid: OverlayGrid, _ states: [UInt8], at: Instant = noon, version: Int = 1
  ) -> OverlayImage {
    OverlayImage(cells: OverlayCells(grid: grid, states: states), at: at, version: version)
  }

  private nonisolated static func opposite(_ state: UInt8) -> UInt8 {
    state == SunState.sun.rawValue ? SunState.shade.rawValue : SunState.sun.rawValue
  }

  /// OVL-4: at least 99.5 % of an overlay's cells agree with LIGHT-1 at their point.
  @Test func theCellsOfARightOverlayAgreeAndThoseOfAWrongOneDoNot() throws {
    let grid = Self.grid(side: 120)
    let cells = try #require(
      computeOverlay(
        grid, sun: sunPosition(at: Self.noon, Self.interlaken), Ridges(), reuse: nil, cancel: .never))
    #expect(Set(cells.states) == [SunState.sun.rawValue, SunState.shade.rawValue])
    let all = Array(cells.states.indices)
    let sun = Agreement.sun(of: Self.image(grid, cells.states))
    let right = Agreement.compare(all, of: cells, sun, Ridges(), .never)
    #expect(right.cells == all.count && Double(right.agreeing) >= 0.995 * Double(right.cells))
    let wrong = OverlayCells(grid: grid, states: cells.states.map(Self.opposite))
    let none = Agreement.compare(all, of: wrong, sun, Ridges(), .never)
    #expect(none.cells == right.cells && none.agreeing == right.cells - right.agreeing)
  }

  @Test func theSunIsThatAtTheCentreOfTheView() {
    let sun = Agreement.sun(of: Self.image(Self.grid(side: 400), []))
    let expected = sunPosition(at: Self.noon, Self.interlaken)
    #expect(abs(sun.azimuth - expected.azimuth) < 0.001)
    #expect(abs(sun.geometricElevation - expected.geometricElevation) < 0.001)
  }

  @Test func aCheckReadsItsTilesAndLetsThemGo() async {
    let grid = Self.grid(side: 40)
    var told = 0
    agreement.observe { told += 1 }
    // On a plain, at noon, everything is in the sun.
    agreement.check(Self.image(grid, Array(repeating: SunState.sun.rawValue, count: grid.columns * grid.rows)))
    #expect(agreement.share == nil)
    await rig.answer()
    #expect(agreement.share == 1 && agreement.cells == 64 && told == 1)
    #expect(!rig.requests.isEmpty && rig.elevation.counts.byNeed[.agreement] == nil)
  }

  /// At night every cell is in shade, and no tile is needed (SKY-4).
  @Test func theShareCountsTheKnownCellsOnly() async throws {
    let grid = Self.grid(side: 400)
    let count = grid.columns * grid.rows
    let (sun, shade, unknown) = (SunState.sun.rawValue, SunState.shade.rawValue, SunState.unknown.rawValue)
    func check(_ state: (Int) -> UInt8) async {
      agreement.check(Self.image(grid, (0..<count).map(state), at: Self.night))
      await rig.answer()
    }
    await check { $0 < 49 ? shade : unknown }
    #expect(agreement.share == nil)
    await check { $0 < 50 ? shade : unknown }
    #expect(agreement.share == 1 && agreement.cells == 50)
    await check { $0 % 2 == 0 ? shade : sun }
    let half = try #require(agreement.share)
    #expect(half > 0.25 && half < 0.75 && agreement.cells == 64)
    // Too few known cells say nothing new: the latest share stays.
    await check { _ in unknown }
    #expect(agreement.share == half && rig.requests.isEmpty)
  }

  @Test func aNewerOverlayReplacesACheckThatStillRuns() async {
    let grid = Self.grid(side: 100)
    let states = Array(repeating: SunState.shade.rawValue, count: grid.columns * grid.rows)
    var told = 0
    agreement.observe { told += 1 }
    agreement.check(Self.image(grid, states, at: Self.night, version: 1))
    agreement.check(Self.image(grid, states, at: Self.night, version: 2))
    await rig.answer()
    #expect(told == 1)
    agreement.check(Self.image(grid, states, at: Self.night, version: 3))
    agreement.shutDown()
    await rig.answer()
    #expect(told == 1)
  }

  @Test func withoutAnOverlayOrWithTheSwitchOffNothingIsAskedFor() async {
    agreement.isOn = true
    await rig.answer()
    agreement.isOn = false
    await rig.answer()
    #expect(rig.requests.isEmpty && agreement.share == nil)
  }

  /// NETW-8: each shown step is checked, but only another area asks again for a tile that failed.
  @Test func aTileThatFailedIsAskedForOnceInAnAreaHoweverManyStepsAreChecked() async {
    let grid = Self.grid(side: 40)
    let states = Array(repeating: SunState.sun.rawValue, count: grid.columns * grid.rows)
    let day = SunshineCore.day(of: CivilDate(year: 2025, month: 12, day: 21), in: FixedZone())
    func rest(east: Double) {
      let centre = LatLon(lat: Self.interlaken.lat, lon: Self.interlaken.lon + east)
      let area = OverlayArea(centre: centre, mapZoom: 12, widthPt: 40, heightPt: 40)
      overlay.show(area: area, day: day, resolution: .normal, selected: day.start)
      // The day's own work would ask for tiles too.
      overlay.cameraMoves()
    }
    func check(_ version: Int) async {
      agreement.check(Self.image(grid, states, version: version))
      // The ground is there, the terrain further on is not.
      await rig.answer { $0.z == 14 ? 500 : nil }
    }
    rest(east: 0)
    await check(1)
    let asked = rig.requests.count
    #expect(rig.requests.contains { !$0.hasPrefix("14/") })
    for version in 2...4 { await check(version) }
    #expect(rig.requests.count == asked)
    rest(east: 0.01)
    await check(5)
    #expect(rig.requests.count > asked)
  }

  @Test func theChoiceIsSpreadAndTheSameForTheSameSeed() {
    let grid = Self.grid(side: 400)
    let cells = OverlayCells(grid: grid, states: Array(repeating: 0, count: grid.columns * grid.rows))
    let chosen = Agreement.chosen(64, of: cells, seed: 7)
    #expect(Set(chosen).count == 64 && chosen == Agreement.chosen(64, of: cells, seed: 7))
    #expect(chosen != Agreement.chosen(64, of: cells, seed: 8))
    // Every quarter of the rows has some.
    #expect(Set(chosen.map { $0 / (cells.states.count / 4 + 1) }).count == 4)
  }
}
