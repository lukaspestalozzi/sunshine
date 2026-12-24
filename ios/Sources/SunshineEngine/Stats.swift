// The latest numbers of the debug box (CFG-4): the engines write the durations, and the store of the
// elevation tiles counts the tiles by their source.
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
