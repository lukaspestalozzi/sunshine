// The clock dialog over the system's wheels, always in 24-hour form (INFO-4, decision I3).
import Observation
import SunshineCore

@MainActor @Observable public final class ClockPickerModel: DialogModel {
  public let root: Element
  public let title = Element(.unnamed, .heading, text: "Select time")
  public let ok = Element(.timeDialogOk, .button, text: "OK")
  public let cancel = Element(.timeDialogCancel, .button, text: "Cancel")
  /// What the wheels show; it changes nothing before `OK`.
  public private(set) var time = WallTime(hour: 0, minute: 0)

  @ObservationIgnored private let app: AppState

  public init(_ app: AppState) {
    self.app = app
    root = Element(.timeDialog, .dialog, name: "Select time", children: [title, cancel, ok])
    cancel.onActivate = { [app] in app.router.dismissDialog() }
    ok.onActivate = { [weak self] in
      guard let self else { return }
      app.router.dismissDialog()
      app.selection.pick(time: self.time)
    }
  }

  public func opened() { time = wallTime(of: app.selection.selected, in: app.selection.zone).0 }

  /// The user has turned the wheels to a time.
  public func pick(_ time: WallTime) { self.time = time }
}
