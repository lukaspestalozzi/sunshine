// The date chip, the time chip and `Now` (INFO-4).
import Observation
import SunshineCore

@MainActor @Observable public final class ChipsModel {
  public let date = Element(.dateButton, .button)
  public let time = Element(.selectedTime, .button)
  public let now = Element(.nowButton, .button, text: "Now")

  @ObservationIgnored private let app: AppState

  public init(_ app: AppState) {
    self.app = app
    date.onActivate = { [app] in app.router.present(.date) }
    time.onActivate = { [app] in app.router.present(.clock) }
    now.onActivate = { [app] in app.selection.now() }
    update()
    app.selection.onChange { [weak self] in self?.update() }
  }

  private func update() {
    let selection = app.selection
    date.show(dateChipText(selection.day.date, currentYear: selection.currentYear))
    time.show(
      timeText(
        selection.selected, in: selection.zone, offsetIfDiffersFrom: nil,
        alwaysOffset: hasOffsetChange(selection.day, in: selection.zone)))
  }
}

/// Whether the offset changes within a day (INFO-4). A change at the very start of the day belongs to
/// no time of it: the whole day has one offset.
func hasOffsetChange(_ day: Day, in zone: any ZoneRules) -> Bool {
  let offset = zone.offsetSeconds(at: day.start)
  return zone.transitions(from: day.start, to: day.end).contains { zone.offsetSeconds(at: $0) != offset }
}

extension Element {
  /// Changes the text, and tells the views only when it is another one.
  func show(_ text: String) {
    if self.text != text { self.text = text }
  }
}
