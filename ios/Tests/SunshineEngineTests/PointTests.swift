import SunshineCore
import SunshineData
import SunshinePlatform
import Testing

@testable import SunshineEngine

/// INFO-1, INFO-2, INFO-6 to INFO-8: the crosshair's horizon, states and periods.
@MainActor
struct PointTests {
  private nonisolated static let interlaken = LatLon(lat: 46.6863, lon: 7.8632)
  private nonisolated static let beside = LatLon(lat: 46.8863, lon: 8.0632)
  private nonisolated static let longyearbyen = LatLon(lat: 78.2232, lon: 15.6267)
  private static let december = day(of: CivilDate(year: 2025, month: 12, day: 21), in: FixedZone())
  private static let june = day(of: CivilDate(year: 2025, month: 6, day: 21), in: FixedZone())

  private let rig: EngineRig
  private let stats: Stats
  private let point: PointEngine
  private var hook: RecordingHook { rig.fake.hook }

  init() throws {
    rig = try EngineRig()
    stats = Stats(elevation: rig.elevation)
    point = PointEngine(
      platform: rig.fake.platform, compute: rig.compute, elevation: rig.elevation,
      overrides: Overrides(platform: rig.fake.platform), altitude: rig.altitude, stats: stats)
    let (point, connectivity) = (point, rig.connectivity)
    connectivity.onChange { if $0 { point.networkReturned() } }
  }

  private func hour(_ hour: Int, _ day: Day = december) -> Instant { day.start + Int64(hour) * 3_600_000 }

  /// The day at noon, and the camera at rest at a place.
  private func begin(at place: LatLon, _ day: Day = december) {
    point.select(day: day, at: hour(12, day))
    point.moved(to: place)
    point.rested(at: place)
  }

  private var phases: [ComputationEvent.Phase] { hook.computations.map(\.phase) }

  private nonisolated static func stated(_ angle: Float, upper: Float? = nil) -> StatedHorizon {
    let all = { [Float](repeating: $0, count: Horizon.azimuths) }
    return StatedHorizon(lower: all(angle), upper: upper.map(all))
  }

  // MARK: Computing

  @Test func whileTheHorizonLoadsOnlyTheNightIsKnown() async {
    begin(at: Self.interlaken)
    #expect(point.periods == .loading && point.horizon == .loading)
    #expect(point.stepState(at: hour(2)) == .night)
    #expect(point.stepState(at: hour(12)) == .notComputed)
    await rig.answer()
    #expect(point.stepState(at: hour(12)) == .sun)
    #expect(point.periods.value?.periods.count == 1)
    #expect(point.horizon.value?.upper == nil && point.horizon.value?.groundHeight == 500)
    #expect(phases == [.started, .ended])
    #expect(stats.timings.sunPeriods != nil)
    if let horizon = stats.timings.horizon, let tiles = stats.timings.horizonTiles {
      #expect(tiles > 0 && tiles <= horizon)
    } else {
      Issue.record("no durations of the horizon")
    }
  }

  @Test func theDirectionOfTheSelectedSunComesFirst() async {
    var states: [StepState] = []
    point.observe { [weak point] in
      if let point {
        states.append(point.state(of: sunPosition(at: Self.december.start + 43_200_000, Self.interlaken)))
      }
    }
    var periods: [Bool] = []
    point.observe { [weak point] in periods.append(point?.periods.value != nil) }
    begin(at: Self.interlaken)
    await rig.answer()
    // The badge has its state before the headline has its periods.
    let firstSun = states.firstIndex(of: .sun) ?? .max
    #expect(firstSun < periods.count && !periods[firstSun])
    #expect(periods.last == true)
    // What the part leaves open is not said to be unknown.
    #expect(!states.contains(.unknown))
  }

  @Test func aZoomATimeAndADateDoNotComputeTheHorizonAgain() async {
    begin(at: Self.interlaken)
    await rig.answer()
    let turned = LatLon(lat: Self.interlaken.lat + 1e-13, lon: Self.interlaken.lon - 1e-13)
    point.moved(to: turned)
    #expect(point.periods.value != nil)
    point.rested(at: turned)
    let before = point.periods
    point.select(day: Self.december, at: hour(8))
    #expect(point.periods == before)
    point.select(day: Self.june, at: hour(8, Self.june))
    // Another date never shows a loading mark: its periods are there at once.
    #expect(point.periods.value != nil && point.periods != before)
    #expect(phases == [.started, .ended])
  }

  @Test func aMovementGivesUpTheComputationAndTheNewPlaceHasItsOwn() async {
    begin(at: Self.interlaken)
    await rig.fake.settled()
    point.moved(to: Self.beside)
    #expect(phases == [.started, .abandoned])
    point.rested(at: Self.beside)
    #expect(phases == [.started, .abandoned, .started])
    await rig.answer { _ in nil }
    #expect(phases == [.started, .abandoned, .started, .ended])
    #expect(point.periods == .unknown)
  }

  @Test func whileTheCameraMovesTheStripStaysAndTheRestLoads() async {
    hook.stateHorizon { $0 == Self.interlaken ? Self.stated(80) : nil }
    begin(at: Self.interlaken)
    #expect(point.stepState(at: hour(12)) == .shade && point.periods == .known(SunPeriods()))
    let version = point.version
    point.moved(to: Self.beside)
    #expect(point.stepState(at: hour(12)) == .shade && point.version == version)
    #expect(point.periods == .loading && point.horizon == .loading)
    #expect(point.state(of: SunPosition(azimuth: 180, geometricElevation: 20)) == .notComputed)
    #expect(point.state(of: SunPosition(azimuth: 180, geometricElevation: -0.3)) == .night)
    point.rested(at: Self.beside)
    #expect(point.stepState(at: hour(12)) == .notComputed)
    await rig.answer { _ in nil }
    #expect(point.stepState(at: hour(12)) == .unknown)
    // Back at the first place, without a stop on the way.
    point.moved(to: Self.interlaken)
    point.rested(at: Self.interlaken)
    #expect(point.stepState(at: hour(12)) == .shade)
  }

  @Test func theWayBackToThePlaceGoesOnWithWhatWasGivenUp() async {
    begin(at: Self.interlaken)
    await rig.fake.settled()
    point.moved(to: Self.beside)
    point.moved(to: Self.interlaken)
    point.rested(at: Self.interlaken)
    await rig.answer { _ in nil }
    #expect(point.stepState(at: hour(12)) == .unknown)
    #expect(phases == [.started, .abandoned, .started, .ended])
  }

  // MARK: Missing terrain and the network

  @Test func withoutAGroundHeightTheDayIsUnknown() async {
    begin(at: Self.interlaken)
    await rig.answer { _ in nil }
    #expect(point.periods == .unknown && point.horizon == .unknown)
    #expect(point.stepState(at: hour(12)) == .unknown && point.stepState(at: hour(2)) == .night)
    #expect(phases == [.started, .ended])
  }

  @Test func theReturnOfTheNetworkComputesAnUnknownHorizonAgain() async {
    rig.fake.connectivity.set(online: false)
    begin(at: Self.interlaken)
    await rig.fake.settled()
    #expect(point.periods == .unknown)
    rig.fake.connectivity.set(online: true)
    #expect(point.periods == .loading)
    await rig.answer()
    #expect(point.periods.value != nil)
    #expect(phases == [.started, .ended, .started, .ended])
    // A complete one stays.
    rig.fake.connectivity.set(online: false)
    rig.fake.connectivity.set(online: true)
    await rig.fake.settled()
    #expect(phases.count == 4)
  }

  @Test func theReturnOfTheNetworkDuringTheComputationComputesOnceMore() async {
    begin(at: Self.interlaken)
    await rig.fake.settled()
    rig.fake.connectivity.set(online: false)
    rig.fake.connectivity.set(online: true)
    await rig.answer { _ in nil }
    #expect(phases == [.started, .ended, .started, .ended])
    #expect(point.periods == .unknown)
  }

  @Test func anIncompleteHorizonKeepsWhatItKnowsWhileItIsComputedAgain() async {
    let isMissing = { (key: TileKey) in key.z == 11 }
    begin(at: Self.interlaken, Self.june)
    await rig.answer { isMissing($0) ? nil : 500 }
    #expect(point.horizon.value?.upper != nil && point.periods == .unknown)
    let known = (0..<24).map { point.stepState(at: hour($0, Self.june)) }
    #expect(known.contains(.unknown) && known.contains(.sun))
    rig.fake.connectivity.set(online: false)
    rig.fake.connectivity.set(online: true)
    #expect(point.periods == .loading)
    let loading = (0..<24).map { point.stepState(at: hour($0, Self.june)) }
    #expect(loading == known.map { $0 == .unknown ? .notComputed : $0 })
    await rig.answer()
    #expect(point.periods.value?.periods.count == 1)
  }

  // MARK: Night (SKY-4, decision 18)

  @Test func theDarkDayNeedsNoHorizonAndTheNextLightDayDoes() async {
    begin(at: Self.longyearbyen)
    await rig.answer()
    #expect(point.periods == .known(SunPeriods()))
    #expect(phases.isEmpty)
    #expect((0..<24).allSatisfy { point.stepState(at: hour($0)) == .night })
    point.select(day: Self.june, at: hour(12, Self.june))
    #expect(point.periods == .loading && phases == [.started])
    point.shutDown()
  }

  // MARK: What a scenario states (STEPS 4.3)

  @Test func aStatedHorizonTakesThePlaceOfTheTerrain() async {
    hook.stateHorizon { _ in Self.stated(-1, upper: 80) }
    begin(at: Self.interlaken)
    #expect(point.stepState(at: hour(12)) == .unknown && point.stepState(at: hour(2)) == .night)
    #expect(point.periods == .unknown)
    await rig.answer()
    #expect(phases.isEmpty)
  }

  /// The stated sun may be up on a day without daylight: then the horizon is needed.
  @Test func aStatedSunIsUpAlsoOnADarkDay() async {
    hook.stateSun(StatedSun(azimuth: 0, geometricElevation: 10))
    begin(at: Self.longyearbyen)
    #expect(phases == [.started])
    point.shutDown()
  }

  @Test func nothingGoesOnAfterTheEnd() async {
    begin(at: Self.interlaken)
    await rig.fake.settled()
    point.shutDown()
    #expect(phases == [.started, .abandoned])
    await rig.answer()
    #expect(phases.count == 2)
  }
}
