// The selected time and day, the step size and the choice of the overlay toggle (INFO-4, INFO-5,
// CLOCK-1 to CLOCK-4, OVL-1, STATE-3).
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
  /// One instant, to the minute (CLOCK-2); on a step while `Sun & shade` is selected (INFO-5).
  public private(set) var selected: Instant
  /// The day of the selected instant in the zone of the last start or return (CLOCK-1).
  public private(set) var day: Day
  public private(set) var overlay = OverlayChoice.off
  /// The device's zone as at the start or the last return to the front (CLOCK-1).
  public private(set) var zone: any ZoneRules
  /// 5 min with the overlay `Off`, else the resolution's step (INFO-5).
  public private(set) var stepMinutes = Selection.plainStep
  /// The year that it is now, which the date chip leaves out (INFO-4).
  public private(set) var currentYear: Int

  @ObservationIgnored private let platform: Platform
  @ObservationIgnored private let settings: Settings
  @ObservationIgnored private let changes = Observers<Void>()
  /// Waits for a New Year while the app is in front.
  @ObservationIgnored private var newYear: (at: Instant, timer: Cancel)?

  private nonisolated static let plainStep = 5
  private nonisolated static let minuteMs: Int64 = 60_000

  public init(platform: Platform, settings: Settings) {
    self.platform = platform
    self.settings = settings
    let zone = platform.clock.zone
    let now = Self.minute(of: platform.clock.now)
    self.zone = zone
    selected = now
    day = SunshineCore.day(of: civilDate(of: now, in: zone), in: zone)
    currentYear = civilDate(of: now, in: zone).year
    // A coarser resolution moves the selected time to one of its steps.
    settings.observe { [weak self] in
      guard let self else { return }
      update(selected, overlay)
    }
  }

  /// The day's last step: the needle stops there (INFO-5).
  public var lastStep: Instant { nearestStep(to: day.end, of: day, stepMinutes: stepMinutes) }

  /// The current time, truncated to the minute: at a launch and at a tap on `Now`.
  public func now() {
    let hasNewYear = readYear()
    if !update(Self.minute(of: platform.clock.now), overlay), hasNewYear { changes.tell() }
  }

  /// `OK` in the date dialog: that date at the same wall-clock time.
  public func pick(date: CivilDate) {
    update(resolve(date, wallTime(of: selected, in: zone).0, in: zone, keeping: selected), overlay)
  }

  /// `OK` in the clock dialog.
  public func pick(time: WallTime) {
    update(resolve(day.date, time, in: zone, keeping: selected), overlay)
  }

  /// An instant of the selected day, from the time tape; it is put on a step.
  public func select(_ t: Instant) { update(nearestStep(to: t, of: day, stepMinutes: stepMinutes), overlay) }

  /// So many steps later, or earlier when negative: the tape's named actions. From a time between two
  /// steps the first one leads to the next step in its direction.
  public func move(steps: Int) {
    guard steps != 0 else { return }
    let step = Int64(stepMinutes) * Self.minuteMs
    let (passed, rest) = (selected - day.start).quotientAndRemainder(dividingBy: step)
    let place = passed + Int64(steps) + (steps < 0 && rest > 0 ? 1 : 0)
    let target = min(max(day.start + place * step, day.start), lastStep)
    // A time after the last step has no later one.
    guard steps < 0 || target > selected else { return }
    update(target, overlay)
  }

  public func choose(_ choice: OverlayChoice) { update(selected, choice) }

  /// Puts back what a return restores (VIEW-4).
  public func restore(selected: Instant, overlay: OverlayChoice) {
    readYear()
    update(selected, overlay)
  }

  /// Calls `f` after every change of the instant, the day, the zone, the step size, the overlay's choice
  /// or the current year.
  public func onChange(_ f: @escaping @MainActor () -> Void) { changes.add { f() } }

  /// The zone has been read again: the instant stays, its day may be another one (CLOCK-1).
  public func enteredForeground() {
    zone = platform.clock.zone
    readYear()
    if !update(selected, overlay) { changes.tell() }
  }

  public func enteredBackground() { stopWaiting() }

  public func shutDown() {
    stopWaiting()
    changes.removeAll()
  }

  /// The one place that changes the selection; whether anything did change.
  @discardableResult
  private func update(_ t: Instant, _ choice: OverlayChoice) -> Bool {
    let step = choice == .off ? Self.plainStep : settings.values.resolution.stepMinutes
    let next = SunshineCore.day(of: civilDate(of: t, in: zone), in: zone)
    let instant = choice == .off ? t : nearestStep(to: t, of: next, stepMinutes: step)
    guard instant != selected || next != day || choice != overlay || step != stepMinutes else { return false }
    selected = instant
    if next != day { day = next }
    if choice != overlay { overlay = choice }
    if step != stepMinutes { stepMinutes = step }
    changes.tell()
    return true
  }

  private static func minute(of t: Instant) -> Instant {
    let past = t.ms % minuteMs
    return t - (past < 0 ? past + minuteMs : past)
  }

  // MARK: The current year

  /// Reads the year that it is and waits for the next one; whether it is another one than before.
  @discardableResult
  private func readYear() -> Bool {
    let now = platform.clock.now
    let year = civilDate(of: now, in: zone).year
    let end = SunshineCore.day(of: CivilDate(year: year + 1, month: 1, day: 1), in: zone).start
    if newYear?.at != end {
      stopWaiting()
      let timer = platform.clock.after(end - now, "new year") { [weak self] in
        guard let self else { return }
        newYear = nil
        if readYear() { changes.tell() }
      }
      newYear = (end, timer)
    }
    guard year != currentYear else { return false }
    currentYear = year
    return true
  }

  private func stopWaiting() {
    newYear?.timer.cancel()
    newYear = nil
  }
}
