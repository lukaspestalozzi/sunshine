import SunshineApp
import SunshinePresentation

/// The agent's side of the steps 101 to 123, 185 to 188, 222, 264: what the date and the clock dialog
/// stand at. The snapshot has everything else. Package 11.
enum ElementsA11yHandlers {
  /// The reading `picker` of `date-dialog`: the date that is picked in the dialog, and the first and
  /// the last one that it offers, as `YYYY-MM-DD`; of `time-dialog`: the hour and minute as `HH:MM`.
  /// They are the values of the dialogs' models, which the views give to the system's pickers. The
  /// stub gives them as the state `picker` of its dialog, separated by spaces.
  @MainActor
  static func handle(_ agent: Agent, _ r: SideRequest) async throws -> SideResponse? {
    guard case .read(.other("picker", let values)) = r, let id = values.first else { return nil }
    let app = try agent.running()
    guard let graph = (app as? GraphApp)?.graph else {
      let texts = try app.element(id).hostedStates["picker"] ?? ""
      return .answer(.texts(texts.split(separator: " ").map(String.init)))
    }
    switch (id, graph.screen.dialog) {
    case ("date-dialog", .date):
      let picker = graph.screen.datePicker
      return .answer(.texts(["\(picker.date)", "\(picker.first)", "\(picker.last)"]))
    case ("time-dialog", .clock):
      let time = graph.screen.clockPicker.time
      return .answer(.texts([two(time.hour) + ":" + two(time.minute)]))
    default: throw SideError(.refused, "#\(id) is not open")
    }
  }

  private static func two(_ n: Int) -> String { n < 10 ? "0\(n)" : "\(n)" }
}
