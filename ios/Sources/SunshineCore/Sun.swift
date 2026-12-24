// The sun's position and the day's events (SKY-1 to SKY-4), by NOAA's solar position algorithm: the
// low-precision series of J. Meeus, "Astronomical Algorithms", as NOAA's solar calculator uses them.
import Foundation

/// Where the sun stands, in degrees: from north clockwise, and above the horizon without refraction.
public struct SunPosition: Sendable, Hashable {
  public var azimuth: Double
  public var geometricElevation: Double

  public init(azimuth: Double, geometricElevation: Double) {
    self.azimuth = azimuth
    self.geometricElevation = geometricElevation
  }
}

private func radians(_ degrees: Double) -> Double { degrees * .pi / 180 }
private func degrees(_ radians: Double) -> Double { radians * 180 / .pi }

/// The sun seen from the earth's centre.
private struct SolarCoordinates {
  /// Radians.
  var declination: Double
  /// The hour angle at the longitude 0°, in degrees: 0 when the sun stands in the south there.
  var hourAngleAtGreenwich: Double

  init(at t: Instant) {
    // Julian centuries since 2000-01-01T12:00:00Z.
    let c = (Double(t.ms) / 86_400_000 - 10_957.5) / 36_525
    let meanLongitude = radians(280.46646 + c * (36_000.76983 + c * 0.0003032))
    let meanAnomaly = radians(357.52911 + c * (35_999.05029 - c * 0.0001537))
    let eccentricity = 0.016708634 - c * (0.000042037 + c * 0.0000001267)
    let equationOfCentre =
      sin(meanAnomaly) * (1.914602 - c * (0.004817 + c * 0.000014)) + sin(2 * meanAnomaly) * (0.019993 - c * 0.000101)
      + sin(3 * meanAnomaly) * 0.000289
    // The moon's ascending node, for nutation; the constant 0.00569° is the aberration.
    let node = radians(125.04 - c * 1934.136)
    let longitude = meanLongitude + radians(equationOfCentre - 0.00569 - 0.00478 * sin(node))
    let meanObliquity = 23 + (26 + (21.448 - c * (46.815 + c * (0.00059 - c * 0.001813))) / 60) / 60
    let obliquity = radians(meanObliquity + 0.00256 * cos(node))
    declination = asin(sin(obliquity) * sin(longitude))

    let halfTangent = tan(obliquity / 2)
    let y = halfTangent * halfTangent
    // Apparent minus mean solar time, as an angle.
    let equationOfTime =
      y * sin(2 * meanLongitude) - 2 * eccentricity * sin(meanAnomaly)
      + 4 * eccentricity * y * sin(meanAnomaly) * cos(2 * meanLongitude) - y * y / 2 * sin(4 * meanLongitude)
      - 1.25 * eccentricity * eccentricity * sin(2 * meanAnomaly)
    // The remainder keeps its sign before 1970, which the trigonometric functions do not mind.
    hourAngleAtGreenwich = Double(t.ms % 86_400_000) / 86_400_000 * 360 - 180 + degrees(equationOfTime)
  }
}

public func sunPosition(at t: Instant, _ p: LatLon) -> SunPosition {
  let sun = SolarCoordinates(at: t)
  let hourAngle = radians(sun.hourAngleAtGreenwich + p.lon)
  let latitude = radians(p.lat)
  // The direction to the sun at the observer.
  let north = sin(sun.declination) * cos(latitude) - cos(sun.declination) * cos(hourAngle) * sin(latitude)
  let east = -cos(sun.declination) * sin(hourAngle)
  let up = sin(sun.declination) * sin(latitude) + cos(sun.declination) * cos(hourAngle) * cos(latitude)
  let azimuth = degrees(atan2(east, north))
  let turned = azimuth < 0 ? azimuth + 360 : azimuth
  return SunPosition(
    azimuth: turned < 360 ? turned : 0,
    geometricElevation: degrees(atan2(up, (north * north + east * east).squareRoot())))
}

/// The elevation with refraction (SKY-2), in degrees.
public func apparentElevation(geometric h: Double) -> Double {
  // Sæmundsson's formula gives arcminutes.
  h > 0 ? h + 1.02 / tan(radians(h + 10.3 / (h + 5.11))) / 60 : h
}

/// The elevation of the sun's upper edge with refraction, in degrees.
public func upperEdge(geometric h: Double) -> Double { apparentElevation(geometric: h) + 0.266 }

// MARK: The day's events

/// The sun's events in a day (SKY-3); nil: none this day.
public struct SunEvents: Sendable, Hashable {
  public var civilDawn, sunrise, sunset, civilDusk: Instant?
  public var dayLengthSeconds: Double

  public init(
    civilDawn: Instant? = nil, sunrise: Instant? = nil, sunset: Instant? = nil, civilDusk: Instant? = nil,
    dayLengthSeconds: Double = 0
  ) {
    self.civilDawn = civilDawn
    self.sunrise = sunrise
    self.sunset = sunset
    self.civilDusk = civilDusk
    self.dayLengthSeconds = dayLengthSeconds
  }
}

/// The geometric elevations of the sun's centre at sunrise and sunset, and at civil dawn and dusk.
private let horizonElevation = -0.833
private let civilTwilightElevation = -6.0

public func sunEvents(of day: Day, _ p: LatLon) -> SunEvents {
  let path = ElevationPath(day, p)
  let sun = path.crossings(of: horizonElevation)
  let twilight = path.crossings(of: civilTwilightElevation)

  // The time above the horizon: from each rise, or the day's start, to the next set, or the day's end.
  var above: Int64 = 0
  var since = path.elevation(day.start) >= horizonElevation ? day.start : nil
  for crossing in sun {
    if let rise = since, !crossing.rising {
      above += crossing.at - rise
      since = nil
    } else if crossing.rising {
      since = since ?? crossing.at
    }
  }
  if let rise = since { above += day.end - rise }

  return SunEvents(
    civilDawn: twilight.first(where: \.rising)?.at, sunrise: sun.first(where: \.rising)?.at,
    sunset: sun.first { !$0.rising }?.at, civilDusk: twilight.first { !$0.rising }?.at,
    dayLengthSeconds: Double(above) / 1000)
}

/// The sun's geometric elevation through a day, cut into pieces in which it only rises or only sets,
/// so that a piece holds at most one crossing of an elevation. The highest and the lowest points are
/// cut points too: near the polar circles the sun may cross the horizon twice within minutes there.
private struct ElevationPath {
  struct Crossing {
    /// The first millisecond on the new side.
    var at: Instant
    var rising: Bool
  }

  private let day: Day
  private let place: LatLon
  private var cuts: [(t: Instant, h: Double)] = []

  init(_ day: Day, _ place: LatLon) {
    self.day = day
    self.place = place
    // One step more at both ends, so that a turning point beside the start or the end is found.
    let step: Int64 = 600_000
    let samples = stride(from: day.start.ms - step, to: day.end.ms + 2 * step, by: Int64.Stride(step)).map {
      (t: Instant(ms: $0), h: Self.elevation(Instant(ms: $0), place))
    }
    for (i, sample) in samples.enumerated() {
      if i > 0, i + 1 < samples.count {
        let (before, after) = (samples[i - 1], samples[i + 1])
        let highest = sample.h >= before.h && sample.h > after.h
        let lowest = sample.h <= before.h && sample.h < after.h
        if highest || lowest {
          let turn = Self.turn(from: before.t, to: after.t, highest: highest, place)
          cuts.append(contentsOf: [sample, turn].sorted { $0.t < $1.t })
          continue
        }
      }
      cuts.append(sample)
    }
  }

  func elevation(_ t: Instant) -> Double { Self.elevation(t, place) }

  /// Where the sun rises to an elevation or falls below it within the day, in order.
  func crossings(of elevation: Double) -> [Crossing] {
    zip(cuts, cuts.dropFirst()).compactMap { from, to in
      let rising = to.h >= elevation
      guard rising != (from.h >= elevation) else { return nil }
      var (before, after) = (from.t, to.t)
      while after - before > 1 {
        let middle = before + (after - before) / 2
        if (self.elevation(middle) >= elevation) == rising { after = middle } else { before = middle }
      }
      return day.start <= after && after < day.end ? Crossing(at: after, rising: rising) : nil
    }
  }

  /// The highest or the lowest point between two instants around it, to the second.
  private static func turn(from: Instant, to: Instant, highest: Bool, _ p: LatLon) -> (t: Instant, h: Double) {
    var (low, high) = (from, to)
    while high - low > 1000 {
      let third = (high - low) / 3
      let (a, b) = (low + third, high - third)
      if (elevation(a, p) < elevation(b, p)) == highest { low = a } else { high = b }
    }
    let t = low + (high - low) / 2
    return (t, elevation(t, p))
  }

  private static func elevation(_ t: Instant, _ p: LatLon) -> Double { sunPosition(at: t, p).geometricElevation }
}
