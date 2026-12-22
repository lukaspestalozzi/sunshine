// The gestures of the time tape (INFO-5, design D5.5): one finger drags, flings and taps it. The strip
// moves under a needle that stands in the middle.
import SunshineCore
import SunshineData
import SunshinePlatform

/// The scale of the tape: time to pt from the needle.
public struct TapeGeometry: Sendable, Hashable {
  public var ptPerHour: Double

  public init(ptPerHour: Double) {
    self.ptPerHour = ptPerHour
  }

  /// How far right of the needle an instant lies.
  public func x(of t: Instant, needle: Instant) -> Double { Double(t - needle) / 3_600_000 * ptPerHour }

  /// The instant that lies so far right of the needle, to the ms.
  public func time(at x: Double, needle: Instant) -> Instant {
    needle + Int64((x / ptPerHour * 3_600_000).rounded())
  }
}

@MainActor public final class TapeGestures: Service {
  public private(set) var geometry = TapeGeometry(ptPerHour: 60)
  /// The exact time under the needle: between two steps while a finger or a fling moves the tape.
  public private(set) var needle: Instant
  /// The tape's width in pt; 0 until it is known.
  public private(set) var widthPt = 0.0

  /// The finger that has the tape; every other one counts for nothing.
  private struct Finger {
    let id: Int
    let downX, downY, downMs: Double
    /// Where the finger took hold of the strip, and the time under the needle then.
    var grab: (x: Double, needle: Instant)
    var isDragging = false
    var mayTap: Bool
    var trail: [(ms: Double, x: Double)]

    /// The speed of the last part of the drag, in pt/s to the right.
    var speed: Double {
      guard let first = trail.first, let last = trail.last, last.ms > first.ms else { return 0 }
      return (last.x - first.x) / (last.ms - first.ms) * 1000
    }
  }

  private let platform: Platform
  private let selection: Selection
  private let moves = Observers<Void>()
  private var finger: Finger?
  private var fling: Cancel?
  /// While the tape itself changes the selection.
  private var isSelecting = false

  /// The map's (overview decision 6); LOOK-4 lets no motion be longer.
  nonisolated static let flingMs = CameraState.flingMs

  public init(platform: Platform, selection: Selection) {
    self.platform = platform
    self.selection = selection
    needle = min(selection.selected, selection.lastStep)
    selection.onChange { [weak self] in self?.selectionChanged() }
  }

  /// Whether a finger moves the tape now.
  public var isDragging: Bool { finger?.isDragging ?? false }
  /// Whether the tape glides on after a fling.
  public var isGliding: Bool { fling != nil }

  /// The tape's width in pt.
  public func viewChanged(widthPt: Double) {
    guard self.widthPt != widthPt else { return }
    self.widthPt = widthPt
    moves.tell()
  }

  /// The samples of one event of the platform, in pt of the tape.
  public func touches(_ samples: [TouchSample]) {
    for sample in samples {
      if sample.phase == .began {
        land(sample)
      } else if finger?.id == sample.id {
        follow(sample)
        if sample.phase == .ended || sample.phase == .cancelled { lift(sample) }
      }
    }
  }

  /// Calls `f` when the needle's time, the scale, the width or the selection has changed.
  public func onChange(_ f: @escaping @MainActor () -> Void) { moves.add { f() } }

  /// The platform takes the finger away when the app leaves the front.
  public func enteredBackground() { letGo() }

  public func shutDown() {
    finger = nil
    fling?.cancel()
    fling = nil
    moves.removeAll()
  }

  // MARK: The finger

  private func land(_ s: TouchSample) {
    guard finger == nil else { return }
    // A finger on a gliding tape holds it and is no tap.
    let mayTap = fling == nil
    fling?.cancel()
    fling = nil
    finger = Finger(
      id: s.id, downX: s.x, downY: s.y, downMs: s.realMs, grab: (s.x, needle), mayTap: mayTap,
      trail: [(s.realMs, s.x)])
  }

  private func follow(_ s: TouchSample) {
    guard var finger else { return }
    finger.trail.append((s.realMs, s.x))
    finger.trail.removeAll { $0.ms < s.realMs - MapGestures.trailMs }
    let (right, down) = (s.x - finger.downX, s.y - finger.downY)
    if (right * right + down * down).squareRoot() > MapGestures.slop { finger.mayTap = false }
    // Along the strip only: a finger that goes up or down scrolls the panel.
    if abs(right) > MapGestures.slop { finger.isDragging = true }
    guard finger.isDragging else {
      self.finger = finger
      return
    }
    let wanted = geometry.time(at: finger.grab.x - s.x, needle: finger.grab.needle)
    let held = onDay(wanted)
    // At an end of the day the strip stands, and it follows again as soon as the finger turns back.
    if held != wanted { finger.grab = (s.x, held) }
    self.finger = finger
    move(to: held)
  }

  private func lift(_ s: TouchSample) {
    guard let finger else { return }
    self.finger = nil
    let speed = min(max(finger.speed, -MapGestures.flingSpeeds.upperBound), MapGestures.flingSpeeds.upperBound)
    if s.phase == .ended, finger.isDragging, abs(speed) >= MapGestures.flingSpeeds.lowerBound {
      glide(speed)
    } else if s.phase == .ended, finger.mayTap, s.realMs - finger.downMs <= MapGestures.tapMs, widthPt > 0 {
      stand(on: geometry.time(at: s.x - widthPt / 2, needle: needle))
    } else if finger.isDragging || !finger.mayTap {
      stand(on: needle)
    }
  }

  private func letGo() {
    let wasMoving = finger != nil || fling != nil
    finger = nil
    fling?.cancel()
    fling = nil
    if wasMoving, needle != min(selection.selected, selection.lastStep) { stand(on: needle) }
  }

  // MARK: What it means

  /// The strip runs on with the finger's speed, slows down evenly to the third power and stops with a
  /// step under the needle; with reduced motion it is there at once.
  private func glide(_ speed: Double) {
    let start = needle
    let way = -speed * Double(Self.flingMs) / 1000 / 3
    let end = step(at: geometry.time(at: way, needle: start))
    guard end != start, !platform.system.reduceMotion else { return stand(on: end) }
    // The motion's speed at its start is three times its way over its time: a way that ends earlier, at
    // an end of the day, takes less time.
    let ms = 3 * abs(geometry.x(of: end, needle: start)) / abs(speed) * 1000
    let length = min(max(Int64(ms.rounded()), 1), Self.flingMs)
    fling = platform.clock.animate(length, "time tape") { [weak self] progress in
      guard let self else { return }
      guard progress < 1 else {
        fling = nil
        return stand(on: end)
      }
      let left = 1 - max(0, progress)
      move(to: start + Int64((Double(end - start) * (1 - left * left * left)).rounded()))
    }
  }

  /// The strip stops with the nearest step under the needle.
  private func stand(on t: Instant) { move(to: step(at: t)) }

  /// The selected time is the step nearest the needle.
  private func move(to t: Instant) {
    let isNew = t != needle
    needle = t
    let before = selection.selected
    isSelecting = true
    selection.select(t)
    isSelecting = false
    if isNew || before != selection.selected { moves.tell() }
  }

  private func step(at t: Instant) -> Instant {
    nearestStep(to: t, of: selection.day, stepMinutes: selection.stepMinutes)
  }

  private func onDay(_ t: Instant) -> Instant { min(max(t, selection.day.start), selection.lastStep) }

  /// Another part of the app has changed the selection: it ends what a finger or a fling does here. A
  /// time between two steps is shown at its place, one after the last step at that step.
  private func selectionChanged() {
    guard !isSelecting else { return }
    finger = nil
    fling?.cancel()
    fling = nil
    needle = min(selection.selected, selection.lastStep)
    moves.tell()
  }
}
