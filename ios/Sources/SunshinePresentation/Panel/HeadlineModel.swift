// The headline with the day's sun periods (INFO-8).
import Observation
import SunshineCore
import SunshineState

@MainActor @Observable public final class HeadlineModel {
  public let headline = Element(.sunshineHeadline, .text)
  /// The parts that never break in themselves: `Sunshine`, then each period.
  public internal(set) var parts: [String] = []

  @ObservationIgnored private let app: AppState

  public init(_ app: AppState) {
    self.app = app
    update()
    app.selection.onChange { [weak self] in self?.update() }
    app.point.observe { [weak self] in self?.update() }
  }

  private func update() {
    let selection = app.selection
    let parts =
      ["Sunshine"] + periodParts(app.point.periods, in: selection.zone, selected: selection.selected)
    guard parts != self.parts else { return }
    self.parts = parts
    headline.text = parts.joined(separator: " ")
  }
}

/// What stands after `Sunshine`. A time carries its UTC offset where that differs from the selected
/// time's; the end of the day is `00:00`.
func periodParts(_ periods: Loadable<SunPeriods>, in zone: any ZoneRules, selected: Instant) -> [String] {
  switch periods {
  case .loading: return ["…"]
  case .unknown: return ["unknown"]
  case .known(let day) where day.periods.isEmpty: return ["none this day"]
  case .known(let day):
    let time = { (t: Instant) in timeText(t, in: zone, offsetIfDiffersFrom: selected, alwaysOffset: false) }
    let last = day.periods.count - 1
    return day.periods.enumerated().map { i, period in
      "\(time(period.start))–\(time(period.end))\(i < last ? "," : "")"
    }
  }
}
