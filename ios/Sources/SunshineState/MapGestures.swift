// The gestures of the map, recognised from its touches on the app's clock (VIEW-6 to VIEW-8, design
// D5.5).
import Foundation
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

/// What one or two fingers do on the map (overview decisions 6, 7 and A12): one finger drags, flings,
/// taps and double-taps, two only zoom. What two fingers do beside changing their distance, a rotation
/// or a tilt, changes nothing (VIEW-6).
@MainActor public final class MapGestures: Service {
  /// How far a finger moves, or two change their distance, before that is no tap any more, in pt.
  nonisolated static let slop = 8.0
  /// A finger that stays longer has not tapped, in real ms.
  nonisolated static let tapMs = 500.0
  /// A second tap within this time and distance of the first makes a double tap.
  nonisolated static let doubleTapMs: Int64 = 250
  nonisolated static let doubleTapPt = 24.0
  /// The last part of a drag, whose speed the map takes over at its end, in real ms.
  nonisolated static let trailMs = 100.0
  /// Slower than this the map stops with the finger; no fling is faster than the second, in pt/s.
  nonisolated static let flingSpeeds = 150.0...5000.0

  private struct Finger {
    let id: Int
    /// Where the finger was when the present gesture began.
    var fromX, fromY: Double
    var x, y: Double
    let downMs: Double
    var trail: [(ms: Double, x: Double, y: Double)]

    init(_ s: TouchSample) {
      id = s.id
      (fromX, fromY, x, y, downMs) = (s.x, s.y, s.x, s.y, s.realMs)
      trail = [(s.realMs, s.x, s.y)]
    }

    var way: Double { hypot(x - fromX, y - fromY) }

    mutating func move(to s: TouchSample) {
      (x, y) = (s.x, s.y)
      trail.append((s.realMs, s.x, s.y))
      trail.removeAll { $0.ms < s.realMs - MapGestures.trailMs }
    }

    mutating func startHere() { (fromX, fromY) = (x, y) }

    /// In pt/s.
    var speed: (x: Double, y: Double) {
      guard let first = trail.first, let last = trail.last, last.ms > first.ms else { return (0, 0) }
      let seconds = (last.ms - first.ms) / 1000
      return ((last.x - first.x) / seconds, (last.y - first.y) / seconds)
    }
  }

  /// Two fingers since the second one came: the zoom follows their distance, about the point that was
  /// between them then.
  private struct Pair {
    let camera: Camera
    let x, y, distance: Double
    let downMs: Double
    var isZooming = false
    var mayTap: Bool
  }

  private enum Mode {
    case none
    /// A finger that has not moved yet. `pair`: the other one of two that may have tapped has left.
    case touching(mayTap: Bool, pair: Pair?)
    case dragging
    case paired(Pair)
  }

  private let platform: Platform
  private let camera: CameraState
  private let gestures = Observers<Void>()
  /// One or two fingers; a third one counts for nothing.
  private var fingers: [Finger] = []
  private var mode = Mode.none
  /// A tap that acts when no second one follows.
  private var tap: (x: Double, y: Double, timer: Cancel)?

  public init(platform: Platform, camera: CameraState) {
    self.platform = platform
    self.camera = camera
  }

  /// The samples of one event of the platform, in the order of time.
  public func touches(_ samples: [TouchSample]) {
    for sample in samples {
      if sample.phase == .began {
        land(sample)
      } else if let i = fingers.firstIndex(where: { $0.id == sample.id }) {
        fingers[i].move(to: sample)
      }
    }
    follow()
    for sample in samples where sample.phase == .ended || sample.phase == .cancelled { lift(sample) }
  }

  /// Calls `f` at the start of every gesture and at every tap on the map (VIEW-13, VIEW-9).
  public func onGesture(_ f: @escaping @MainActor () -> Void) { gestures.add { f() } }

  /// The map's actions for assistive technology (LOOK-5), which stand for the gesture of two fingers.
  public func zoom(in isIn: Bool) {
    gestures.tell()
    if isIn { camera.zoomIn() } else { camera.zoomOut() }
  }

  public func enteredBackground() { forget() }

  public func shutDown() {
    forget()
    gestures.removeAll()
  }

  /// The platform takes the fingers away when the app leaves the front, and a tap that waits is late.
  private func forget() {
    tap?.timer.cancel()
    tap = nil
    fingers = []
    mode = .none
  }

  // MARK: Fingers

  private func land(_ s: TouchSample) {
    // A finger on the map holds it.
    camera.stop()
    tap?.timer.cancel()
    switch fingers.count {
    case 0:
      fingers = [Finger(s)]
      mode = .touching(mayTap: true, pair: nil)
    case 1:
      tap = nil
      var mayTap = false
      if case .touching(true, _) = mode { mayTap = true }
      fingers.append(Finger(s))
      let (a, b) = (fingers[0], fingers[1])
      fingers[0].startHere()
      mode = .paired(
        Pair(
          camera: camera.camera, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: max(hypot(b.x - a.x, b.y - a.y), 1),
          downMs: a.downMs, mayTap: mayTap))
    default:
      if case .paired(var pair) = mode {
        pair.mayTap = false
        mode = .paired(pair)
      }
    }
  }

  private func follow() {
    switch mode {
    case .none: break
    case .touching:
      guard fingers[0].way > Self.slop else { return }
      tap = nil
      mode = .dragging
      gestures.tell()
      drag()
    case .dragging: drag()
    case .paired(var pair):
      if fingers.contains(where: { $0.way > Self.slop }) { pair.mayTap = false }
      let distance = max(hypot(fingers[1].x - fingers[0].x, fingers[1].y - fingers[0].y), 1)
      if !pair.isZooming, abs(distance - pair.distance) > Self.slop {
        pair.isZooming = true
        gestures.tell()
      }
      mode = .paired(pair)
      guard pair.isZooming else { return }
      let (x, y) = fromCentre(pair.x, pair.y)
      let zoom = pair.camera.zoom + log2(distance / pair.distance)
      camera.set(pair.camera.zoomed(to: zoom, aboutRight: x, below: y), animated: false)
    }
  }

  /// The map stays under the finger, the first pt included.
  private func drag() {
    let finger = fingers[0]
    fingers[0].startHere()
    guard finger.way > 0 else { return }
    camera.set(
      camera.camera.dragged(right: finger.x - finger.fromX, down: finger.y - finger.fromY), animated: false)
  }

  private func lift(_ s: TouchSample) {
    guard let i = fingers.firstIndex(where: { $0.id == s.id }) else { return }
    let finger = fingers.remove(at: i)
    let hasLeft = s.phase == .ended
    switch mode {
    case .none: break
    case .touching(let mayTap, let pair):
      mode = .none
      if hasLeft, let pair, s.realMs - pair.downMs <= Self.tapMs {
        tappedWithTwo(pair)
      } else if hasLeft, mayTap, s.realMs - finger.downMs <= Self.tapMs {
        tapped(finger.x, finger.y)
      } else {
        tap = nil
      }
    case .dragging:
      mode = .none
      if hasLeft { fling(finger.speed) }
    case .paired(let pair):
      // The other finger may go on with a drag of its own.
      fingers[0].startHere()
      mode = .touching(mayTap: false, pair: hasLeft && pair.mayTap ? pair : nil)
    }
  }

  // MARK: What they mean

  /// The map runs on with the finger's speed and stops by itself.
  private func fling(_ speed: (x: Double, y: Double)) {
    let whole = hypot(speed.x, speed.y)
    guard whole >= Self.flingSpeeds.lowerBound else { return }
    // The motion's speed at its start is three times its way over its time.
    let share = min(1, Self.flingSpeeds.upperBound / whole) * Double(CameraState.flingMs) / 1000 / 3
    camera.animate(
      to: camera.camera.dragged(right: speed.x * share, down: speed.y * share), ms: CameraState.flingMs)
  }

  private func tapped(_ x: Double, _ y: Double) {
    gestures.tell()
    if let first = tap, hypot(x - first.x, y - first.y) <= Self.doubleTapPt {
      tap = nil
      return zoom(by: 1, x, y)
    }
    let (right, below) = fromCentre(x, y)
    let place = camera.camera.position(right: right, below: below)
    let timer = platform.clock.after(Self.doubleTapMs, "double tap") { [weak self] in
      guard let self else { return }
      tap = nil
      camera.set(Camera(centre: place, zoom: camera.camera.zoom), animated: true)
    }
    tap = (x, y, timer)
  }

  private func tappedWithTwo(_ pair: Pair) {
    gestures.tell()
    zoom(by: -1, pair.x, pair.y)
  }

  private func zoom(by levels: Double, _ x: Double, _ y: Double) {
    let (right, below) = fromCentre(x, y)
    let now = camera.camera
    camera.set(now.zoomed(to: now.zoom + levels, aboutRight: right, below: below), animated: true)
  }

  private func fromCentre(_ x: Double, _ y: Double) -> (right: Double, below: Double) {
    (x - camera.widthPt / 2, y - camera.heightPt / 2)
  }
}
