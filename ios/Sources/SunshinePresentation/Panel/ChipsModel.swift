// The date chip, the time chip and `Now` (INFO-4). Stub: package 24 writes the body.
import Observation

@MainActor @Observable public final class ChipsModel {
  public let date = Element(.dateButton, .button)
  public let time = Element(.selectedTime, .button)
  public let now = Element(.nowButton, .button, text: "Now")

  public init(_ app: AppState) {
    date.onActivate = { [app] in app.router.present(.date) }
    time.onActivate = { [app] in app.router.present(.clock) }
    now.onActivate = { [app] in app.selection.now() }
  }
}
