import SunshineAgent
import SunshinePlatform

/// Whether anything can have changed the screen since it was last at rest or last read. The app does
/// nothing by itself once it is idle (STEPS 5.2): only a message, a finger or `simctl` moves it, and each
/// of them counts here. So a step that only reads need not wait for a display frame again, nor ask XCTest
/// for the same tree again, which took 0.4 s a time (round 8). Trust-critical (QA-8).
final class Stillness: Sendable {
  private struct State {
    var changes = 0
    /// The number of changes when the screen last showed everything.
    var shown: Int?
    var last: Reading?
    /// When Hands last moved something.
    var touched: ContinuousClock.Instant?
  }
  /// The elements of the screen with what the app's process said of them.
  private struct Reading {
    var changes: Int
    var said: ScreenReading
    var elements: [ElementSnapshot]
  }
  private let state = Guarded(State())

  var changes: Int { state.with { $0.changes } }

  /// Something may have changed what the screen shows.
  func changed() { state.with { $0.changes += 1 } }

  /// Hands has done something to the screen just now.
  func touched() { state.with { $0.touched = .now } }

  /// How long a control may still look pressed. SwiftUI shows it so for a moment after the finger has left, by
  /// a clock of its own that no layer's animation tells of (round 9: Sun with 8 % of the ground under it).
  static let pressed = Duration.milliseconds(500)
  var looksPressed: Duration? {
    guard let left = state.with({ $0.touched })?.advanced(by: Self.pressed), left > .now else { return nil }
    return ContinuousClock.now.duration(to: left)
  }

  /// Whether nothing has changed since the simulator showed what the app had drawn.
  var isShown: Bool { state.with { $0.shown == $0.changes } }

  /// The simulator shows what the app drew after so many changes.
  func shows(_ changes: Int) { state.with { $0.shown = changes } }

  /// Whether a reading of the same rest exists; `elements(said:)` gives it.
  var hasReading: Bool { state.with { $0.last?.changes == $0.changes } }

  /// The last reading, where nothing has changed and the app's process still says the same.
  func elements(said: ScreenReading) -> [ElementSnapshot]? {
    state.with { s in
      guard let last = s.last, last.changes == s.changes, last.said == said else { return nil }
      return last.elements
    }
  }

  /// `changes`: their number before the reading began.
  func keep(_ elements: [ElementSnapshot], said: ScreenReading, since changes: Int) {
    state.with { s in
      s.last = s.changes == changes ? Reading(changes: changes, said: said, elements: elements) : nil
    }
  }

  /// The readings of the harness app that change nothing.
  private static let readings: Set = [
    "harness-window", "harness-background", "harness-front", "harness-device", "harness-elements", "harness-files",
    "harness-slider", "harness-picked-time", "harness-picker", "harness-edits-text", "harness-scene", "harness-typed",
    "harness-settings", "harness-touches", "harness-location",
  ]

  /// Whether a message can change what the app shows. A wait for idle says it itself.
  static func changes(_ r: SideRequest) -> Bool {
    switch r {
    case .hello, .nextDue, .idle, .pixels: false
    case .read(.other(let name, _)): !readings.contains(name)
    case .read: false
    default: true
    }
  }

  /// The commands of Hands that only look.
  static let looks: Set = ["ping", "state", "snapshot", "look"]
  /// The commands of `simctl` that only read.
  static let reads: Set = ["io", "get_app_container"]
}
