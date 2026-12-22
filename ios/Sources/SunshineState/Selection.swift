// The selected time and day, the step size and the choice of the overlay toggle (INFO-4, INFO-5,
// CLOCK-1 to CLOCK-4, OVL-1, STATE-3). Stub: package 24 writes the body.
import Observation
import SunshineCore
import SunshineData
import SunshinePlatform

/// The overlay toggle (OVL-1).
public enum OverlayChoice: String, Sendable, Codable, CaseIterable {
  case off
  case sunShade
}

@MainActor @Observable public final class Selection: Service {
  public private(set) var selected: Instant
  /// The day of the selected instant in the zone of the last start or return (CLOCK-1).
  public private(set) var day: Day
  public private(set) var overlay = OverlayChoice.off

  @ObservationIgnored private let platform: Platform
  @ObservationIgnored private let settings: Settings
  @ObservationIgnored private let changes = Observers<Void>()

  public init(platform: Platform, settings: Settings) {
    self.platform = platform
    self.settings = settings
    let now = platform.clock.now
    selected = now
    day = SunshineCore.day(of: civilDate(of: now, in: platform.clock.zone), in: platform.clock.zone)
  }

  public var zone: any ZoneRules { platform.clock.zone }

  /// 5 min with the overlay `Off`, else the resolution's step (INFO-5).
  public var stepMinutes: Int { overlay == .off ? 5 : settings.values.resolution.stepMinutes }

  /// The current time, truncated to the minute: at a launch and at a tap on `Now`.
  public func now() {}

  /// `OK` in the date dialog: that date at the same wall-clock time.
  public func pick(date: CivilDate) {}

  /// `OK` in the clock dialog.
  public func pick(time: WallTime) {}

  /// An instant of the selected day, from the time tape; it is put on a step.
  public func select(_ t: Instant) {}

  /// So many steps later, or earlier when negative: the tape's named actions.
  public func move(steps: Int) {}

  public func choose(_ choice: OverlayChoice) {
    guard overlay != choice else { return }
    overlay = choice
    changes.tell()
  }

  /// Puts back what a return restores (VIEW-4).
  public func restore(selected: Instant, overlay: OverlayChoice) {
    self.selected = selected
    self.overlay = overlay
    changes.tell()
  }

  /// Calls `f` after every change of the instant, the day, the step size or the overlay's choice.
  public func onChange(_ f: @escaping @MainActor () -> Void) { changes.add { f() } }

  public func shutDown() { changes.removeAll() }
}
