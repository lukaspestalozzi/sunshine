import Foundation
import SunshineCore
import Testing

struct SunTests {
  private static let interlaken = LatLon(lat: 46.6863, lon: 7.8632)
  private static let hour: Int64 = 3_600_000
  /// 2025-01-01T00:00:00Z.
  private static let newYear = Instant(ms: 1_735_689_600_000)

  /// A day of 24 hours, so many days after 2025-01-01 in UTC.
  private func day(_ n: Int, hours: Int64 = 24) -> Day {
    let start = Self.newYear + Int64(n) * 24 * Self.hour
    return Day(date: addDays(CivilDate(year: 2025, month: 1, day: 1), n), start: start, end: start + hours * Self.hour)
  }

  // MARK: SKY-1, SKY-2

  /// NREL's Solar Position Algorithm (Reda and Andreas, 2008; ±0.0003°) as pvlib computes it, without
  /// refraction: another algorithm than NOAA's, all over the earth and from 2000 to 2099.
  private static let positions: [(Int64, Double, Double, Double, Double)] = [
    // Interlaken, 2025-12-21T11:00Z.
    (1_766_314_800_000, 46.6863, 7.8632, 173.497, 19.613),
    // Quito, 2000-03-20T14:00Z.
    (953_560_800_000, -0.1807, -78.4678, 89.713, 39.691),
    // Sydney, 2050-01-15T03:30Z.
    (2_525_830_200_000, -33.8688, 151.2093, 298.564, 67.201),
    // Longyearbyen, 2099-06-21T22:58Z.
    (4_085_765_880_000, 78.2232, 15.6267, 359.611, 11.647),
    // Honolulu, 2030-09-01T04:00Z.
    (1_914_465_600_000, 21.3069, -157.8583, 274.941, 10.295),
    // Suva, 2026-11-05T18:00Z.
    (1_793_901_600_000, -18.1416, 178.4419, 104.363, 7.211),
  ]

  @Test(arguments: positions)
  func thePositionIsThatOfNRELsAlgorithm(ms: Int64, lat: Double, lon: Double, azimuth: Double, elevation: Double) {
    let sun = sunPosition(at: Instant(ms: ms), LatLon(lat: lat, lon: lon))
    #expect(abs(sun.azimuth - azimuth) <= 0.05, "\(sun)")
    #expect(abs(sun.geometricElevation - elevation) <= 0.02, "\(sun)")
  }

  @Test func theAzimuthIsFrom0UpTo360AndGrowsInTheNorth() {
    var previous = sunPosition(at: Self.newYear, Self.interlaken).azimuth
    var turns = 0
    for n in 1...1440 {
      let azimuth = sunPosition(at: Self.newYear + Int64(n) * 60_000, Self.interlaken).azimuth
      #expect(0 <= azimuth && azimuth < 360)
      if azimuth < previous { turns += 1 }
      previous = azimuth
    }
    #expect(turns == 1)
  }

  @Test func thePositionGoesOnBefore1970() {
    // The sun moves by less than 0.005° in a second, also over the epoch and over midnight.
    let before = sunPosition(at: Instant(ms: -500), Self.interlaken)
    let after = sunPosition(at: Instant(ms: 500), Self.interlaken)
    #expect(abs(before.azimuth - after.azimuth) < 0.01)
    #expect(abs(before.geometricElevation - after.geometricElevation) < 0.01)
  }

  @Test func refractionIsSaemundssonsAndOnlyAbove0() {
    #expect(apparentElevation(geometric: -0.725) == -0.725)
    #expect(apparentElevation(geometric: 0) == 0)
    // By hand: 1.02 / tan(0.53° + 10.3° / 5.64) = 24.789′, and 1.02 / tan(45.2055°) = 1.0127′.
    #expect(abs(apparentElevation(geometric: 0.53) - 0.94315) < 0.00001)
    #expect(abs(apparentElevation(geometric: 45) - 45.01688) < 0.00001)
    #expect(abs(apparentElevation(geometric: 90) - 90) < 0.0001)
  }

  @Test func theUpperEdgeIs0266AboveTheCentre() {
    #expect(upperEdge(geometric: -0.266) == 0)
    #expect(upperEdge(geometric: 23.33) == apparentElevation(geometric: 23.33) + 0.266)
  }

  // MARK: SKY-3

  /// What the definition gives, read every minute: the first crossings and the time above the horizon.
  private func sampled(_ day: Day, _ p: LatLon) -> (
    dawn: Instant?, rise: Instant?, set: Instant?, dusk: Instant?, s: Double
  ) {
    let step: Int64 = 60_000
    var out: (dawn: Instant?, rise: Instant?, set: Instant?, dusk: Instant?, s: Double) = (nil, nil, nil, nil, 0)
    var before = sunPosition(at: day.start, p).geometricElevation
    var t = day.start
    while t < day.end {
      if before >= -0.833 { out.s += Double(step) / 1000 }
      t = t + step
      let h = sunPosition(at: t, p).geometricElevation
      if before < -6, h >= -6 { out.dawn = out.dawn ?? t }
      if before < -0.833, h >= -0.833 { out.rise = out.rise ?? t }
      if before >= -0.833, h < -0.833 { out.set = out.set ?? t }
      if before >= -6, h < -6 { out.dusk = out.dusk ?? t }
      before = h
    }
    return out
  }

  @Test func theEventsAreThoseOfTheDefinition() {
    // Around the polar circles the events come and go; the poles have one sunrise a year.
    for lat in [-90, -66.2, -33.9, 0, 46.6863, 65.9, 67.4, 69.6492, 78.2232, 90] {
      for n in stride(from: 0, to: 365, by: 19) {
        let p = LatLon(lat: lat, lon: Double(n) - 180)
        let day = day(n, hours: Int64(23 + n % 3))
        let events = sunEvents(of: day, p)
        let expected = sampled(day, p)
        for (found, wanted) in [
          (events.civilDawn, expected.dawn), (events.sunrise, expected.rise), (events.sunset, expected.set),
          (events.civilDusk, expected.dusk),
        ] {
          #expect((found == nil) == (wanted == nil), "\(lat)°, day \(n)")
          if let found, let wanted { #expect(0 <= wanted - found && wanted - found <= 60_000, "\(lat)°, day \(n)") }
        }
        #expect(abs(events.dayLengthSeconds - expected.s) <= 120, "\(lat)°, day \(n)")
      }
    }
  }

  @Test func anEventIsTheMillisecondOfItsElevation() throws {
    let events = sunEvents(of: day(354), Self.interlaken)
    let elevation = { (t: Instant) in sunPosition(at: t, Self.interlaken).geometricElevation }
    let (dawn, sunrise) = (try #require(events.civilDawn), try #require(events.sunrise))
    let (sunset, dusk) = (try #require(events.sunset), try #require(events.civilDusk))
    #expect(elevation(sunrise) >= -0.833 && elevation(sunrise - 1) < -0.833)
    #expect(elevation(sunset) < -0.833 && elevation(sunset - 1) >= -0.833)
    #expect(elevation(dawn) >= -6 && elevation(dawn - 1) < -6)
    #expect(elevation(dusk) < -6 && elevation(dusk - 1) >= -6)
    #expect(events.dayLengthSeconds == Double(sunset - sunrise) / 1000)
  }

  /// The day starts with its events included and ends before those of its end (CLOCK-3).
  @Test func anEventAtTheStartOrTheEndOfTheDay() throws {
    let whole = day(354)
    let sunrise = try #require(sunEvents(of: whole, Self.interlaken).sunrise)
    let from = sunEvents(of: Day(date: whole.date, start: sunrise, end: whole.end), Self.interlaken)
    #expect(from.sunrise == sunrise)
    let to = sunEvents(of: Day(date: whole.date, start: whole.start, end: sunrise), Self.interlaken)
    #expect(to.sunrise == nil && to.civilDawn != nil && to.dayLengthSeconds == 0)
  }

  /// A sun that shows itself for less than ten minutes, or hides for less, between two samples.
  @Test func aRiseAndASetWithinMinutesAreFound() throws {
    // The day of the lowest noon that still reaches the horizon, for latitudes just beyond the circle.
    let n = 354
    let noon = try #require(
      (0..<1440).map { day(n).start + Int64($0) * 60_000 }
        .max {
          sunPosition(at: $0, LatLon(lat: 67, lon: 0)).geometricElevation
            < sunPosition(at: $1, LatLon(lat: 67, lon: 0)).geometricElevation
        })
    var (low, high) = (66.0, 69.0)
    for _ in 0..<40 {
      let middle = (low + high) / 2
      if sunPosition(at: noon, LatLon(lat: middle, lon: 0)).geometricElevation >= -0.833 {
        low = middle
      } else {
        high = middle
      }
    }
    // 0.001° south of the last latitude with a sunrise the sun shows itself for some minutes.
    let events = sunEvents(of: day(n), LatLon(lat: low - 0.001, lon: 0))
    let (sunrise, sunset) = (try #require(events.sunrise), try #require(events.sunset))
    #expect(sunrise < sunset && sunset - sunrise < 600_000)
    #expect(events.dayLengthSeconds == Double(sunset - sunrise) / 1000)
    #expect(sunEvents(of: day(n), LatLon(lat: low + 0.001, lon: 0)).sunrise == nil)
  }

  @Test func aDayWithoutLengthHasNoEvents() {
    let t = Self.newYear
    #expect(sunEvents(of: Day(date: day(0).date, start: t, end: t), Self.interlaken) == SunEvents())
  }
}
