// The sun's position and the day's events (SKY-1 to SKY-4). Stub: package 14 writes the bodies.

/// Where the sun stands, in degrees: from north clockwise, and above the horizon without refraction.
public struct SunPosition: Sendable, Hashable {
  public var azimuth: Double
  public var geometricElevation: Double

  public init(azimuth: Double, geometricElevation: Double) {
    self.azimuth = azimuth
    self.geometricElevation = geometricElevation
  }
}

public func sunPosition(at t: Instant, _ p: LatLon) -> SunPosition { SunPosition(azimuth: 0, geometricElevation: 0) }

/// The elevation with refraction (SKY-2), in degrees.
public func apparentElevation(geometric h: Double) -> Double { h }

/// The elevation of the sun's upper edge with refraction, in degrees.
public func upperEdge(geometric h: Double) -> Double { h }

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

public func sunEvents(of day: Day, _ p: LatLon) -> SunEvents { SunEvents() }
