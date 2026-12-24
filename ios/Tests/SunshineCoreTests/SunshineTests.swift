import Testing

@testable import SunshineCore

/// LIGHT-1, LIGHT-2 and SKY-4. The cases check the states and periods on terrain; these tests check
/// the edges of the rules, and that a day is searched through to the minute.
struct SunshineTests {
  private static let interlaken = LatLon(lat: 46.6863, lon: 7.8632)

  /// The sun whose upper edge stands at an angle.
  private static func sun(upperEdge edge: Double, azimuth: Double = 180) -> SunPosition {
    var (low, high) = (-90.0, 90.0)
    for _ in 0..<100 {
      let middle = (low + high) / 2
      if upperEdge(geometric: middle) < edge { low = middle } else { high = middle }
    }
    return SunPosition(azimuth: azimuth, geometricElevation: high)
  }

  private static func flat(_ angle: Float) -> Horizon {
    Horizon(lower: [Float](repeating: angle, count: 1440), groundHeight: 0)
  }

  private static func day(_ year: Int, _ month: Int, _ date: Int) -> Day {
    SunshineCore.day(of: CivilDate(year: year, month: month, day: date), in: FixedZone())
  }

  // MARK: The state

  @Test func aStateComparesTheUpperEdgeWithTheHorizon() {
    #expect(sunState(sun: Self.sun(upperEdge: 10.01), horizon: Self.flat(10)) == .sun)
    #expect(sunState(sun: Self.sun(upperEdge: 9.99), horizon: Self.flat(10)) == .shade)
    // At the horizon itself it is shade.
    let sun = SunPosition(azimuth: 180, geometricElevation: 10)
    let edge = Float(upperEdge(geometric: 10))
    #expect((sunState(sun: sun, horizon: Self.flat(edge)) == .sun) == (upperEdge(geometric: 10) > Double(edge)))
  }

  @Test func betweenTheBoundsTheStateIsUnknown() {
    var horizon = Self.flat(2)
    horizon.upper = [Float](repeating: 6, count: 1440)
    let states = [1.9, 2.1, 5.9, 6.1].map { sunState(sun: Self.sun(upperEdge: $0), horizon: horizon) }
    #expect(states == [.shade, .unknown, .unknown, .sun])
  }

  @Test func theHorizonCountsInTheSunsDirectionOnly() {
    var horizon = Self.flat(20)
    (horizon.lower[720], horizon.lower[721]) = (0, 8)
    #expect(sunState(sun: Self.sun(upperEdge: 5, azimuth: 180.1), horizon: horizon) == .sun)
    #expect(sunState(sun: Self.sun(upperEdge: 5, azimuth: 180.2), horizon: horizon) == .shade)
  }

  @Test func withoutAHorizonOnlyTheNightIsKnown() {
    #expect(sunState(sun: Self.sun(upperEdge: 0.01), horizon: nil) == .unknown)
    #expect(sunState(sun: Self.sun(upperEdge: -0.01), horizon: nil) == .shade)
  }

  /// Seen from a summit the terrain lies below 0°, but the night begins at 0° all the same.
  @Test func atNightAHorizonBelowZeroGivesNoSun() {
    #expect(upperEdge(geometric: -0.266) == 0)
    let sun = SunPosition(azimuth: 180, geometricElevation: -0.266)
    #expect(sunState(sun: sun, horizon: Self.flat(-1)) == .shade)
    #expect(sunState(sun: Self.sun(upperEdge: 0.001), horizon: Self.flat(-1)) == .sun)
  }

  @Test func nightIsWhileTheUpperEdgeIsAtOrBelowZero() throws {
    let day = Self.day(2025, 12, 21)
    let nights = steps(of: day, stepMinutes: 5).filter { isNight(at: $0, Self.interlaken) }
    let periods = try #require(sunPeriods(of: day, at: Self.interlaken, horizon: Self.flat(-5)))
    let period = try #require(periods.periods.first)
    #expect(periods.periods.count == 1)
    #expect(nights == steps(of: day, stepMinutes: 5).filter { $0 < period.start || $0 >= period.end })
  }

  // MARK: The periods

  @Test(arguments: [(2025, 12, 21), (2025, 6, 21), (2026, 3, 29)])
  func aPeriodBeginsAndEndsAtTheChangeOfTheState(_ year: Int, _ month: Int, _ date: Int) throws {
    let day = Self.day(year, month, date)
    // A mountain in the south, which the sun passes behind in winter only.
    var horizon = Self.flat(3)
    for n in 700..<760 { horizon.lower[n] = 30 }
    let periods = try #require(sunPeriods(of: day, at: Self.interlaken, horizon: horizon)).periods
    #expect(periods.count == (month == 12 ? 2 : 1))
    let state = { (t: Instant) in sunState(sun: sunPosition(at: t, Self.interlaken), horizon: horizon) }
    for (start, end) in periods {
      #expect(state(start) == .sun && state(start - 1) == .shade)
      #expect(state(end) == .shade && state(end - 1) == .sun)
    }
    // Every minute of the day lies on the right side.
    for t in steps(of: day, stepMinutes: 5) {
      #expect((state(t) == .sun) == periods.contains { $0.start <= t && t < $0.end })
    }
  }

  /// The sun passes 0.25° in about a minute: one azimuth above or below the sun is a gap or a period.
  @Test func gapsAndPeriodsOfAMinuteAreFound() throws {
    let day = Self.day(2025, 12, 21)
    for (around, one) in [(Float(3), Float(60)), (60, 0)] {
      var horizon = Self.flat(around)
      horizon.lower[720] = one
      let periods = try #require(sunPeriods(of: day, at: Self.interlaken, horizon: horizon)).periods
      if around == 3 {
        #expect(periods.count == 2)
        let gap = periods[1].start - periods[0].end
        #expect((30_000...130_000).contains(gap))
      } else {
        #expect(periods.count == 1)
        #expect((20_000...90_000).contains(periods[0].end - periods[0].start))
      }
    }
  }

  @Test func aDayWithoutTheSunAboveTheHorizonHasNoPeriod() {
    #expect(sunPeriods(of: Self.day(2025, 12, 21), at: Self.interlaken, horizon: Self.flat(30)) == SunPeriods())
  }

  @Test func theMidnightSunShinesFromTheDaysStartToItsEnd() throws {
    let day = Self.day(2025, 6, 21)
    let periods = try #require(sunPeriods(of: day, at: LatLon(lat: 75, lon: 20), horizon: Self.flat(1)))
    #expect(periods == SunPeriods(periods: [(day.start, day.end)]))
  }

  @Test func anEmptyDayHasNoPeriod() {
    let t = Instant(ms: 1_325_239_200_000)
    let day = Day(date: CivilDate(year: 2011, month: 12, day: 30), start: t, end: t)
    #expect(sunPeriods(of: day, at: Self.interlaken, horizon: Self.flat(0)) == SunPeriods())
  }

  @Test func anUnknownStateByDayMakesThePeriodsUnknown() {
    let day = Self.day(2025, 12, 21)
    let periods = { (azimuths: Range<Int>, upper: Float) -> SunPeriods? in
      var horizon = Self.flat(3)
      var bounds = horizon.lower
      for n in azimuths { bounds[n] = upper }
      horizon.upper = bounds
      return sunPeriods(of: day, at: Self.interlaken, horizon: horizon)
    }
    // In the sun's way at noon.
    #expect(periods(720..<722, 40) == nil)
    // Not as high as the sun stands there.
    #expect(periods(720..<722, 10) != nil)
    // Where the sun is at night only.
    #expect(periods(100..<200, 40) != nil)
    // A narrow band everywhere: the sun is in it for a few seconds as it rises.
    #expect(periods(0..<1440, 3.001) == nil)
  }

  @Test func withoutAHorizonThePeriodsAreUnknownUnlessItIsNightAllDay() {
    let day = Self.day(2025, 12, 21)
    #expect(sunPeriods(of: day, at: Self.interlaken, horizon: nil) == nil)
    #expect(sunPeriods(of: day, at: LatLon(lat: 75, lon: 20), horizon: nil) == SunPeriods())
  }

  // MARK: Time

  /// Prints readings and asserts none of them (design D10). In a debug build they say little.
  @Test func benchmarkOfTheSunPeriodsOfADay() {
    let day = Self.day(2025, 12, 21)
    let horizon = Self.flat(10)
    let time = ContinuousClock().measure {
      for _ in 0..<10 { _ = sunPeriods(of: day, at: Self.interlaken, horizon: horizon) }
    }
    print("sun periods of a day: \(time / 10) (mean of 10, one thread, \(OverlayTests.build))")
  }
}
