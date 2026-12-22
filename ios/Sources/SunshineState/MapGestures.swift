// The gestures of the map, recognised from its touches on the app's clock (VIEW-6 to VIEW-8, design
// D5.5). Stub: package 22 writes the body.
import SunshineCore
import SunshineData
import SunshinePlatform

public enum TouchPhase: String, Sendable, Codable {
  case began
  case moved
  case ended
  case cancelled
}

/// One finger at one moment, in pt of the view that it touches.
public struct TouchSample: Sendable, Hashable, Codable {
  /// The same for a finger from `began` to `ended`.
  public var id: Int
  public var phase: TouchPhase
  public var x, y: Double
  public var at: Instant
  /// Real milliseconds of any origin: the spacing that a velocity is taken from (D5.5).
  public var realMs: Double

  public init(id: Int, phase: TouchPhase, x: Double, y: Double, at: Instant, realMs: Double) {
    self.id = id
    self.phase = phase
    self.x = x
    self.y = y
    self.at = at
    self.realMs = realMs
  }
}

@MainActor public final class MapGestures: Service {
  private let platform: Platform
  private let camera: CameraState
  private let gestures = Observers<Void>()

  public init(platform: Platform, camera: CameraState) {
    self.platform = platform
    self.camera = camera
  }

  /// The samples of one event of the platform, in the order of time.
  public func touches(_ samples: [TouchSample]) {}

  /// Calls `f` at the start of every gesture and at every tap on the map (VIEW-13, VIEW-9).
  public func onGesture(_ f: @escaping @MainActor () -> Void) { gestures.add { f() } }

  public func shutDown() { gestures.removeAll() }
}
