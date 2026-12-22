// The timed works of STEPS 6.16, run through the engine's own entry points (step 195). Stub:
// packages 21, 27 and 28 write the bodies.
import SunshineCore
import SunshineData
import SunshinePlatform

public enum Work: String, Sendable, Codable, CaseIterable {
  case sunPosition
  case altitude
  case horizon
  case sunPeriods
  case overlay
  case freshDay
  case dayAfterPan
  case freshDayAfterPan
}

/// The timed view of step 194.
public struct TimedView: Sendable, Hashable {
  public var area: OverlayArea
  public var day: Day
  public var selected: Instant
  public var resolution: Resolution

  public init(area: OverlayArea, day: Day, selected: Instant, resolution: Resolution) {
    self.area = area
    self.day = day
    self.selected = selected
    self.resolution = resolution
  }
}

public enum WorkResult: Sendable, Hashable, Codable {
  /// Real milliseconds, and the tiles that were read from the storage rather than from memory.
  case done(milliseconds: Double, coldTiles: Int)
  /// Its engine is not there yet.
  case notBuilt
  case failed(String)
}

@MainActor public final class Works: Service {
  private let platform: Platform
  private let compute: Compute
  private let elevation: ElevationStore
  private let point: PointEngine
  private let overlay: OverlayEngine

  public init(
    platform: Platform, compute: Compute, elevation: ElevationStore, point: PointEngine, overlay: OverlayEngine
  ) {
    self.platform = platform
    self.compute = compute
    self.elevation = elevation
    self.point = point
    self.overlay = overlay
  }

  public func run(_ work: Work, view: TimedView, _ done: @escaping @MainActor (WorkResult) -> Void) {
    platform.tasks.main("work") { done(.notBuilt) }
  }
}
