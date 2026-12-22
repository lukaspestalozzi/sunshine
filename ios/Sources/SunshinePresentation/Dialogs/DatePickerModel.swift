// The date dialog over the system's calendar (INFO-4, decision I3). Stub: package 24 writes the body.
import Observation
import SunshineCore

@MainActor @Observable public final class DatePickerModel: DialogModel {
  public let root: Element
  public let ok = Element(.dateDialogOk, .button, text: "OK")
  public let cancel = Element(.dateDialogCancel, .button, text: "Cancel")
  /// What the calendar shows as picked; it changes nothing before `OK`.
  public private(set) var date = CivilDate(year: 2000, month: 1, day: 1)
  public let first = CivilDate(year: 2000, month: 1, day: 1)
  public let last = CivilDate(year: 2100, month: 12, day: 31)

  @ObservationIgnored private let app: AppState

  public init(_ app: AppState) {
    self.app = app
    root = Element(.dateDialog, .dialog, name: "Date", children: [cancel, ok])
    cancel.onActivate = { [app] in app.router.dismissDialog() }
    ok.onActivate = { [weak self] in
      guard let self else { return }
      app.router.dismissDialog()
      app.selection.pick(date: self.date)
    }
  }

  public func opened() { date = app.selection.day.date }

  /// The user has picked a date in the calendar.
  public func pick(_ date: CivilDate) { self.date = date }
}
