// What is computed for the crosshair: altitude, horizon and the day's sun periods (INFO-1, INFO-2,
// INFO-6 to INFO-8). Stub: package 27 writes the body.
import SunshineCore
import SunshineData
import SunshinePlatform

@MainActor public final class PointEngine: Service {
  public var altitude: Loadable<Double> { point.altitude }
  public private(set) var horizon = Loadable<Horizon>.unknown
  public private(set) var periods = Loadable<SunPeriods>.unknown

  private let platform: Platform
  private let compute: Compute
  private let elevation: ElevationStore
  private let overrides: Overrides
  private let point: PointAltitude
  private let stats: Stats
  private let changes = Observers<Void>()

  public init(
    platform: Platform, compute: Compute, elevation: ElevationStore, overrides: Overrides, altitude: PointAltitude,
    stats: Stats
  ) {
    self.platform = platform
    self.compute = compute
    self.elevation = elevation
    self.overrides = overrides
    point = altitude
    self.stats = stats
    altitude.observe { [weak self] in self?.changes.tell() }
  }

  /// The camera moves: the altitude follows, the horizon and the periods are loading.
  public func moved(to p: LatLon) { point.moved(to: p) }

  /// The camera is at rest: the horizon is computed when the location is a new one.
  public func rested(at p: LatLon) {}

  /// The selected day. Only the periods are computed again (INFO-2, INFO-8).
  public func select(day: Day) {}

  public func networkReturned() { point.networkReturned() }

  /// The crosshair's own state at an instant of the selected day (LIGHT-1, SKY-4): what the strip and
  /// the badge show without an overlay.
  public func stepState(at t: Instant) -> StepState { .unknown }

  public func observe(_ f: @escaping @MainActor () -> Void) { changes.add { f() } }

  public func shutDown() { changes.removeAll() }
}
