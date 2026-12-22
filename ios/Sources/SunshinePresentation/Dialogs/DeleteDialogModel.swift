// The confirmation of a region's deletion (REG-6). Stub: package 32 writes the body.
import Observation
import SunshineState

@MainActor @Observable public final class DeleteDialogModel: DialogModel {
  public let root: Element
  /// `Delete the offline region <name>?`
  public let question = Element(.deleteDialogText, .text)
  public let confirm = Element(.deleteDialogConfirm, .button, text: "Delete")
  public let cancel = Element(.deleteDialogCancel, .button, text: "Cancel")

  @ObservationIgnored private let app: AppState

  public init(_ app: AppState) {
    self.app = app
    root = Element(.deleteDialog, .dialog, children: [question, cancel, confirm])
    cancel.onActivate = { [app] in app.router.dismissDialog() }
    confirm.onActivate = { [app] in
      guard case .deleteRegion(let region) = app.router.dialog else { return }
      app.router.dismissDialog()
      app.regions.delete(region)
    }
  }

  /// Fills the question for the region that the router names.
  public func opened() {}
}
