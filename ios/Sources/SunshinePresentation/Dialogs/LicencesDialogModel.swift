// The notices of the bundled works (CFG-3). Stub: package 23 writes the body.
import Observation

@MainActor @Observable public final class LicencesDialogModel: DialogModel {
  public let root: Element
  public let title = Element(.unnamed, .heading, text: "Open-source licences")
  /// One row for each work of `licences.json`.
  public let works = ListElement<Element>(.unnamed)
  public let close = Element(.licencesDialogClose, .button, text: "Close")

  @ObservationIgnored private let app: AppState

  public init(_ app: AppState) {
    self.app = app
    root = Element(.licencesDialog, .dialog, children: [title, works, close])
    close.onActivate = { [app] in app.router.dismissDialog() }
  }

  public func opened() {}
}
