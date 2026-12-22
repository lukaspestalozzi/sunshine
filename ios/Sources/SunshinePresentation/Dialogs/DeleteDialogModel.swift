// The confirmation of a region's deletion (REG-6).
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
    root = Element(.deleteDialog, .dialog, name: "Delete region", children: [question, cancel, confirm])
    cancel.onActivate = { [app] in app.router.dismissDialog() }
    confirm.onActivate = { [app] in
      guard case .deleteRegion(let region) = app.router.dialog else { return }
      app.router.dismissDialog()
      app.regions.delete(region)
    }
    follow(app.platform.tasks, "delete dialog") { [weak self] in self?.show() }
  }

  /// Fills the question for the region that the router names.
  public func opened() { show() }

  /// At a return the dialog is open before the stored regions are read: until then it asks nothing and
  /// deletes nothing (VIEW-4). A dialog that leaves keeps its question.
  private func show() {
    let regions = app.regions.regions
    guard case .deleteRegion(let id) = app.router.dialog else { return }
    let region = regions.first { $0.id == id }
    question.text = region.map { "Delete the offline region \(app.name(of: $0))?" } ?? ""
    question.isShown = region != nil
    confirm.isEnabled = region != nil
  }
}
