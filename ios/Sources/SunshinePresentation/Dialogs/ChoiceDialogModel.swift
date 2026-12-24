// The single-choice dialog of a setting (CFG-1): a tap on an option chooses it and closes the dialog,
// `Cancel` changes nothing.
import Observation
import SunshineState

@MainActor @Observable public final class ChoiceDialogModel: DialogModel {
  public let root: Element
  /// The entry's label.
  public let title = Element(.unnamed, .heading)
  /// One row for each option; the chosen one is selected.
  public let options = ListElement<Element>(.unnamed, .choiceGroup)
  public let cancel = Element(.choiceDialogCancel, .button, text: "Cancel")

  @ObservationIgnored private let app: AppState

  public init(_ app: AppState) {
    self.app = app
    root = Element(.choiceDialog, .dialog, children: [title, options, cancel])
    cancel.onActivate = { [app] in app.router.dismissDialog() }
  }

  /// Fills the dialog for the setting that the router names.
  public func opened() {
    guard case .choice(let name) = app.router.dialog else { return }
    let choice = SettingChoice(name, app.settings)
    root.name = choice.label
    title.text = choice.label
    options.name = choice.label
    options.rows = choice.options.enumerated().map { i, text in
      let row = Element(.choiceOption(text), .option, text: text)
      row.isSelected = i == choice.chosen
      row.onActivate = { [weak self] in self?.choose(i, of: name) }
      return row
    }
  }

  private func choose(_ option: Int, of name: SettingName) {
    // The dialog shows the choice while it leaves.
    for (i, row) in options.rows.enumerated() { row.isSelected = i == option }
    SettingChoice(name, app.settings).choose(option)
    app.router.dismissDialog()
    // The system asks for access only now that the user has chosen it (POS-2).
    if name == .startAt, app.settings.values.startAt == .myLocation { app.location.startAtChosen() }
  }
}
