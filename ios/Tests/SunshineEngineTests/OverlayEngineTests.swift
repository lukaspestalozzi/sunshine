import SunshineCore
import SunshineData
import SunshinePlatform
import Testing

@testable import SunshineEngine

/// OVL-2, OVL-6 to OVL-9: which steps are computed, when, and what stays of them.
@MainActor
struct OverlayEngineTests {
  private static let interlaken = LatLon(lat: 46.6863, lon: 7.8632)
  private static let winter = day(of: CivilDate(year: 2025, month: 12, day: 21), in: FixedZone())
  private static let nextDay = day(of: CivilDate(year: 2025, month: 12, day: 22), in: FixedZone())
  /// Few cells and 24 steps a day.
  private static let coarse = Resolution(cellPt: 8, stepMinutes: 60)

  private let rig: EngineRig
  private let stats: Stats
  private let engine: OverlayEngine

  init() throws {
    rig = try EngineRig()
    stats = Stats(elevation: rig.elevation)
    engine = OverlayEngine(
      platform: rig.fake.platform, compute: rig.compute, elevation: rig.elevation, connectivity: rig.connectivity,
      stats: stats)
  }

  private func area(zoom: Double = 14, east: Double = 0) -> OverlayArea {
    let middle = worldPt(Self.interlaken, mapZoom: zoom)
    return OverlayArea(
      centre: latLon(worldPtX: middle.x + east, y: middle.y, mapZoom: zoom), mapZoom: zoom, widthPt: 200, heightPt: 160)
  }

  private func show(
    _ hour: Int, _ day: Day = Self.winter, zoom: Double = 14, east: Double = 0, _ resolution: Resolution = Self.coarse
  ) {
    engine.show(
      area: area(zoom: zoom, east: east), day: day, resolution: resolution,
      selected: day.start + Int64(hour) * 3_600_000)
  }

  private var events: [(step: OverlayStep, phase: ComputationEvent.Phase)] {
    rig.fake.hook.computations.compactMap { if case .overlay(let step) = $0.kind { (step, $0.phase) } else { nil } }
  }
  private func count(_ phase: ComputationEvent.Phase) -> Int { events.count { $0.phase == phase } }
  private func isUniform(_ state: SunState) -> Bool {
    engine.shown?.cells.states.allSatisfy { $0 == state.rawValue } == true
  }

  @Test func theSelectedStepComesFirstAndThenTheNearerOnes() async throws {
    show(12)
    #expect(engine.notice == .computing && engine.shown == nil && engine.readySteps == 0)
    await rig.fake.settled()
    // Its tiles are not there yet: nothing else has begun.
    #expect(count(.started) == 1)
    await rig.answer()
    #expect(engine.notice == nil && isUniform(.sun))
    #expect(engine.readySteps == 24 && count(.started) == 24 && count(.ended) == 24 && count(.abandoned) == 0)
    let hours = events.filter { $0.phase == .started }.map { ($0.step.step - Self.winter.start) / 3_600_000 }
    #expect(hours.map { abs($0 - 12) } == hours.map { abs($0 - 12) }.sorted())
    #expect(stats.timings.overlay != nil && stats.timings.wholeDay != nil)
    #expect(engine.stepState(at: Self.winter.start) == .night)
    #expect(engine.stepState(at: Self.winter.start + 12 * 3_600_000) == .sun)
    #expect(engine.dayStats.steps == 24 && engine.dayStats.keptDays == 1 && engine.dayStats.reusedCells == 0)
  }

  /// BUDGET-6: the steps of a day share their tiles in memory, also where the day needs more of them than
  /// usually stay: none is read from the storage or the network a second time.
  @Test func aDayReadsEachOfItsTilesOnceHoweverManyItNeeds() async throws {
    let rig = try EngineRig(memoryLimit: 4 << 20)
    let engine = OverlayEngine(
      platform: rig.fake.platform, compute: rig.compute, elevation: rig.elevation, connectivity: rig.connectivity,
      stats: Stats(elevation: rig.elevation))
    engine.show(
      area: area(), day: Self.winter, resolution: Resolution(cellPt: 16, stepMinutes: 120),
      selected: Self.winter.start + 12 * 3_600_000)
    await rig.answer()
    #expect(engine.readySteps == 12 && rig.requests.count > 8)
    #expect(Set(rig.requests).count == rig.requests.count)
    #expect(rig.fake.hook.tileReads.isEmpty)
    #expect(rig.elevation.counts.memoryBytes == Int64(rig.requests.count) << 20)
    engine.hide()
    #expect(rig.elevation.counts.memoryBytes == 4 << 20)
  }

  /// The largest view, an iPad Pro in full screen at the lowest zoom: the store has room for all tiles of
  /// its longest and its shortest day, and for a quarter of its usual limit beside them.
  @Test(arguments: [6, 12]) func theLargestIPadsDayFitsIntoTheStoresBound(_ month: Int) {
    let day = SunshineCore.day(of: CivilDate(year: 2025, month: month, day: 21), in: FixedZone())
    let area = OverlayArea(centre: Self.interlaken, mapZoom: 11, widthPt: 1032, heightPt: 1376)
    let shown = OverlayDay(OverlayDay.Key(area: area, day: day, resolution: .normal))
    var needed: Set<TileKey> = []
    for (sun, isNight) in zip(shown.suns, shown.nights) where !isNight {
      needed.formUnion(overlayTiles(shown.grid, sun: sun))
    }
    #expect(needed.count > 500)
    #expect(shown.tiles >= needed.count && shown.tiles + 64 <= ElevationStore.mostTiles)
  }

  @Test func theNightNeedsNoTileAndAReadyStepIsShownAtOnce() async throws {
    show(2)
    await rig.fake.settled()
    #expect(engine.notice == nil && isUniform(.shade))
    show(3)
    #expect(engine.notice == nil && engine.shown?.at == Self.winter.start + 3 * 3_600_000)
    // The overlay before it stays until the new step is there.
    show(12)
    #expect(engine.notice == .computing && isUniform(.shade))
    await rig.answer()
    #expect(isUniform(.sun) && engine.readySteps == 24)
    let started = events.filter { $0.phase == .started }.map(\.step)
    #expect(World.isWithoutRepeat(events))
    #expect(Set(started).count == 24)
  }

  @Test func theSameAgainChangesNothing() async {
    show(2)
    await rig.answer()
    var told = 0
    engine.observe { told += 1 }
    show(2)
    await rig.fake.settled()
    #expect(told == 0 && count(.started) == 24)
  }

  @Test func aNewerTimeCancelsTheComputationOfTheOlderOne() async {
    show(12)
    await rig.fake.settled()
    show(2)
    await rig.fake.settled()
    #expect(isUniform(.shade) && engine.notice == nil && count(.abandoned) >= 1)
    await rig.answer()
    #expect(isUniform(.shade) && engine.shown?.at == Self.winter.start + 2 * 3_600_000)
    #expect(engine.readySteps == 24)
  }

  @Test func theLastStepOfALongDragIsShownWhileEveryTileIsMissing() async {
    for hour in stride(from: 15, through: 9, by: -1) {
      show(hour)
      await rig.fake.settled()
      show(hour, Self.winter, Resolution(cellPt: 8, stepMinutes: 30))
      await rig.fake.settled()
    }
    show(2)
    await rig.fake.settled()
    #expect(isUniform(.shade) && engine.notice == nil)
    show(12)
    await rig.fake.settled()
    #expect(engine.notice == .computing)
    await rig.answer()
    #expect(isUniform(.sun) && engine.readySteps == 24)
  }

  @Test func ofCausesThatComeTogetherOnlyTheLastOneIsComputed() async {
    show(2, Self.winter, Resolution(cellPt: 4, stepMinutes: 60))
    show(2, Self.winter, Resolution(cellPt: 4, stepMinutes: 120))
    await rig.answer()
    #expect(count(.started) == 12 && count(.abandoned) == 0)
  }

  @Test func offAndLowZoomsDrawNothingAskForNothingAndKeepTheDays() async {
    show(12)
    await rig.fake.settled()
    engine.hide()
    await rig.fake.settled()
    #expect(engine.shown == nil && engine.notice == nil)
    let asked = rig.requests.count
    let started = count(.started)
    await rig.answer()
    #expect(rig.requests.count == asked && count(.started) == started && count(.ended) == 0)
    show(12)
    await rig.answer()
    #expect(engine.readySteps == 24)
    show(12, zoom: 10.9)
    #expect(engine.shown == nil && engine.notice == .zoomIn && engine.readySteps == 0)
    #expect(engine.stepState(at: Self.winter.start) == .notComputed)
    let before = count(.started)
    show(12)
    #expect(isUniform(.sun) && engine.notice == nil && engine.readySteps == 24)
    await rig.answer()
    #expect(count(.started) == before)
  }

  @Test func aKeptDayComputesOnlyWhatIsMissing() async {
    show(2)
    await rig.fake.settled()
    let ready = engine.readySteps
    #expect(ready > 0 && ready < 24)
    show(2, Self.nextDay)
    await rig.fake.settled()
    // The day before it waits for a tile and holds the background's thread: no day is done.
    #expect(engine.notice == nil && stats.timings.wholeDay == nil)
    show(2)
    #expect(engine.notice == nil && engine.readySteps == ready && isUniform(.shade))
    await rig.answer()
    #expect(engine.readySteps == 24 && World.isWithoutRepeat(events))
    #expect(engine.dayStats.keptDays == 2)
    // A memory warning leaves the shown day.
    engine.memoryWarning()
    #expect(engine.dayStats.keptDays == 1 && engine.readySteps == 24)
  }

  @Test func theFourOtherDaysUsedLastAreNeverDropped() async {
    let days = (0..<40).map { day(of: addDays(CivilDate(year: 2025, month: 1, day: 1), $0), in: FixedZone()) }
    for one in days {
      show(2, one)
      await rig.fake.settled()
    }
    #expect(engine.dayStats.keptDays == 32)
    for one in days.suffix(5) {
      show(2, one)
      #expect(engine.notice == nil && engine.shown?.at == one.start + 2 * 3_600_000)
    }
  }

  @Test func unknownCellsAreTriedAgainWhenTheNetworkReturnsAndWhenTheDayIsShown() async {
    show(12)
    await rig.answer { $0.z == 14 ? nil : 500 }
    #expect(engine.notice == nil && isUniform(.unknown) && engine.readySteps == 24)
    #expect(engine.stepState(at: Self.winter.start + 12 * 3_600_000) == .unknown)
    // No loop.
    let started = count(.started)
    await rig.answer()
    #expect(count(.started) == started)
    show(12, Self.nextDay)
    await rig.answer { $0.z == 14 ? nil : 500 }
    rig.fake.connectivity.set(online: false)
    await rig.fake.settled()
    rig.fake.connectivity.set(online: true)
    engine.networkReturned()
    #expect(engine.notice == nil && isUniform(.unknown))
    await rig.answer()
    #expect(isUniform(.sun))
    show(12)
    await rig.answer()
    #expect(isUniform(.sun) && engine.stepState(at: Self.winter.start + 11 * 3_600_000) == .sun)
  }

  @Test func offlineAnUnknownDayStaysAsItIs() async {
    show(12)
    await rig.answer { $0.z == 14 ? nil : 500 }
    engine.hide()
    rig.fake.connectivity.set(online: false)
    let started = count(.started)
    show(12)
    await rig.fake.settled()
    #expect(isUniform(.unknown) && count(.started) == started)
  }

  @Test func afterAPanTheCellsOfTheKeptDayAreTakenOver() async {
    show(12)
    await rig.answer()
    show(12, east: 100)
    #expect(engine.notice == .computing && isUniform(.sun))
    await rig.answer()
    #expect(engine.notice == nil && isUniform(.sun) && engine.readySteps == 24)
    #expect(engine.shown?.cells.grid == grid(east: 100))
    #expect(engine.dayStats.reusedCells > 0.4 && engine.dayStats.reusedCells < 0.6)
    // Never from another zoom (OVL-8).
    show(12, zoom: 15)
    await rig.answer()
    #expect(engine.dayStats.reusedCells == 0 && isUniform(.sun))
  }

  /// PRIN-2: while the camera moves the engine still holds the day before, which says nothing of another.
  @Test func ofAnotherDayNothingIsKnown() async {
    show(12)
    await rig.answer()
    #expect(engine.stepState(at: Self.winter.end - 1) == .night)
    #expect(engine.stepState(at: Self.nextDay.start) == .notComputed)
    #expect(engine.stepState(at: Self.nextDay.start + 12 * 3_600_000) == .notComputed)
    #expect(engine.stepState(at: Self.winter.start - 1) == .notComputed)
    #expect(engine.readySteps(of: Self.winter) == 24 && engine.readySteps(of: Self.nextDay) == 0)
  }

  /// VIEW-8: no elevation tile is requested for the overlay while the camera moves.
  @Test func whileTheCameraMovesNoTileIsAskedFor() async {
    show(12)
    await rig.fake.settled()
    // Its first tiles, which lead to more.
    let asked = rig.requests.count
    #expect(asked > 0 && count(.started) == 1)
    engine.cameraMoves()
    engine.cameraMoves()
    #expect(count(.abandoned) == 1)
    await rig.answer()
    #expect(rig.requests.count == asked && count(.started) == 1 && engine.shown == nil)
    // At rest at the same place it goes on where it was.
    show(12)
    await rig.answer()
    #expect(isUniform(.sun) && engine.notice == nil && engine.readySteps == 24 && rig.requests.count > asked)
    #expect(Set(rig.requests).count == rig.requests.count)
    engine.cameraMoves()
    show(12)
    await rig.answer()
    #expect(isUniform(.sun) && engine.notice == nil && World.isWithoutRepeat(events))
  }

  /// OVL-8, BUDGET-4: a window that is made larger or smaller by a finger passes many areas.
  @Test func theAreasPassedByPushOutNoKeptDay() async {
    show(12)
    await rig.answer()
    for n in 1...40 {
      show(12, east: 1000 + Double(n))
      await rig.fake.settled()
    }
    show(12)
    #expect(engine.notice == nil && isUniform(.sun) && engine.readySteps == 24)
    #expect(engine.dayStats.keptDays == 1)
  }

  private func grid(east: Double) -> OverlayGrid {
    let area = area(east: east)
    return OverlayGrid(
      centre: area.centre, mapZoom: area.mapZoom, widthPt: area.widthPt, heightPt: area.heightPt, cellPt: 8)
  }

  @Test func packedCellsAreTheSameCells() throws {
    let grid = grid(east: 0)
    let count = grid.columns * grid.rows
    let mixed = OverlayCells(grid: grid, states: (0..<count).map { UInt8($0 * 7 % 3) })
    let parts = grid.parts(3).map { part in
      PackedCells(ComputedStep(parts: [PackedCells(mixed)], version: 1, sunShift: 0, attempt: 0).cells(on: part))
    }
    let step = ComputedStep(parts: parts, version: 1, sunShift: 0, attempt: 0)
    #expect(step.cells(on: grid).states == mixed.states && step.hasUnknown)
    #expect(step.bytes <= count / 4 + 3)
    #expect(
      step.state(column: grid.firstColumn + 4, row: grid.firstRow + 1)?.rawValue == mixed.states[grid.columns + 4])
    #expect(step.state(column: grid.firstColumn - 1, row: grid.firstRow) == nil)
    // Beside it: what both have, and unknown elsewhere.
    let beside = self.grid(east: 96)
    let cells = step.cells(on: beside)
    let shift = beside.firstColumn - grid.firstColumn
    #expect(shift > 0)
    #expect(cells.states[0] == mixed.states[shift] && cells.states[beside.columns - 1] == SunState.unknown.rawValue)
    let shade = PackedCells(OverlayCells(grid: grid, states: Array(repeating: 1, count: count)))
    #expect(shade.uniform == 1 && shade.bytes == 0 && !shade.hasUnknown)
  }
}

/// STEPS 242 over a list of reports.
private enum World {
  static func isWithoutRepeat(_ events: [(step: OverlayStep, phase: ComputationEvent.Phase)]) -> Bool {
    var ended: Set<OverlayStep> = []
    for (step, phase) in events {
      if phase == .started, ended.contains(step) { return false }
      if phase == .ended { ended.insert(step) }
    }
    return true
  }
}
