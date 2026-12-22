// SKY-1 to SKY-4. Stubs: package 14 writes the bodies.

public struct SunPosition: Sendable {
  public var azimuth: Double
  public var geometricElevation: Double

  public init(azimuth: Double, geometricElevation: Double) {
    self.azimuth = azimuth
    self.geometricElevation = geometricElevation
  }
}

public struct SunEvents: Sendable {
  public var civilDawn: Instant?
  public var sunrise: Instant?
  public var sunset: Instant?
  public var civilDusk: Instant?
  public var dayLengthSeconds: Double

  public init(civilDawn: Instant?, sunrise: Instant?, sunset: Instant?, civilDusk: Instant?, dayLengthSeconds: Double) {
    self.civilDawn = civilDawn
    self.sunrise = sunrise
    self.sunset = sunset
    self.civilDusk = civilDusk
    self.dayLengthSeconds = dayLengthSeconds
  }
}

public func sunPosition(at t: Instant, _ p: LatLon) -> SunPosition { SunPosition(azimuth: 0, geometricElevation: 0) }
public func apparentElevation(geometric h: Double) -> Double { 0 }
public func upperEdge(geometric h: Double) -> Double { 0 }
public func sunEvents(of day: Day, _ p: LatLon) -> SunEvents {
  SunEvents(civilDawn: nil, sunrise: nil, sunset: nil, civilDusk: nil, dayLengthSeconds: 0)
}
