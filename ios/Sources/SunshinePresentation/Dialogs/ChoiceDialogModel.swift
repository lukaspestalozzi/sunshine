// The single-choice dialog of a setting (CFG-1). Stub: package 23 writes the body.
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
  public func opened() {}
}
