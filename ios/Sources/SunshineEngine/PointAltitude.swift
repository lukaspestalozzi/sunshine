// The altitude of the crosshair (INFO-1). Stub: package 21 writes the body.
import SunshineCore
import SunshineData
import SunshinePlatform

/// A value on its way: `…`, the value, or `unknown` (STATE-1).
public enum Loadable<T: Sendable>: Sendable {
  case loading
  case known(T)
  case unknown

  public var value: T? {
    if case .known(let value) = self { return value }
    return nil
  }
}

extension Loadable: Equatable where T: Equatable {}

@MainActor public final class PointAltitude: Service {
  public private(set) var altitude = Loadable<Double>.unknown

  private let platform: Platform
  private let compute: Compute
  private let elevation: ElevationStore
  private let changes = Observers<Void>()

  public init(platform: Platform, compute: Compute, elevation: ElevationStore) {
    self.platform = platform
    self.compute = compute
    self.elevation = elevation
  }

  /// The crosshair is at a location: called at every frame of a movement. With the tiles in memory
  /// the altitude is there before this returns.
  public func moved(to p: LatLon) {}

  /// Tries an unknown altitude again.
  public func networkReturned() {}

  public func observe(_ f: @escaping @MainActor () -> Void) { changes.add { f() } }

  public func shutDown() { changes.removeAll() }
}
