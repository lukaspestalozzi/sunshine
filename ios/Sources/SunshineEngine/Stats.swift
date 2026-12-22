// The latest numbers of the debug box (CFG-4). Stub: package 21 writes the body.
import SunshineData
import SunshinePlatform

/// The durations of `Timings`, in real milliseconds; nil: none since the launch.
public struct Timings: Sendable, Hashable {
  public var horizon, horizonTiles, sunPeriods, overlay, wholeDay: Double?

  public init() {}
}

@MainActor public final class Stats: Service {
  /// The engines write it at the end of each computation.
  public var timings = Timings() {
    didSet { if timings != oldValue { changes.tell() } }
  }
  /// The tiles read for the overlay and the horizon, by their source, and the memory used.
  public var tiles: TileCounts { elevation.counts }

  private let elevation: ElevationStore
  private let changes = Observers<Void>()

  public init(elevation: ElevationStore) {
    self.elevation = elevation
  }

  public func observe(_ f: @escaping @MainActor () -> Void) { changes.add { f() } }

  public func shutDown() { changes.removeAll() }
}
