// The agreement check of the debug box: random cells of the shown overlay against LIGHT-1 (CFG-4).
// Stub: package 30 writes the body.
import SunshineCore
import SunshineData
import SunshinePlatform

@MainActor public final class Agreement: Service {
  /// The latest share of cells that agree, 0 to 1; nil: none yet.
  public private(set) var share: Double?

  private let platform: Platform
  private let compute: Compute
  private let elevation: ElevationStore
  private let overlay: OverlayEngine
  private let changes = Observers<Void>()

  public init(platform: Platform, compute: Compute, elevation: ElevationStore, overlay: OverlayEngine) {
    self.platform = platform
    self.compute = compute
    self.elevation = elevation
    self.overlay = overlay
  }

  /// The debug switch `Agreement check`.
  public var isOn = false

  public func observe(_ f: @escaping @MainActor () -> Void) { changes.add { f() } }

  public func shutDown() { changes.removeAll() }
}
