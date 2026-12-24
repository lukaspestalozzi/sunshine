// The whole screen: the page in front, its dialog, and the way back (design D4.5, VIEW-1, VIEW-2).
import Observation
import SunshineState

@MainActor @Observable public final class ScreenModel {
  public let map: MapScreenModel
  public let settings: SettingsPageModel
  public let customResolution: CustomResolutionPageModel
  public let search: SearchPageModel
  public let offlineMaps: OfflineMapsPageModel

  public let datePicker: DatePickerModel
  public let clockPicker: ClockPickerModel
  public let choice: ChoiceDialogModel
  public let delete: DeleteDialogModel
  public let licences: LicencesDialogModel

  /// How the page and the dialog in front are drawn while they come and go (LOOK-4).
  public let pages: PagesModel
  public let sheet: SheetModel
  /// What VoiceOver is told when a page or a dialog comes and goes, and with it the status messages.
  public let voice: VoiceModel

  @ObservationIgnored private let app: AppState

  public init(_ app: AppState) {
    self.app = app
    map = MapScreenModel(app)
    settings = SettingsPageModel(app)
    customResolution = CustomResolutionPageModel(app)
    search = SearchPageModel(app)
    offlineMaps = OfflineMapsPageModel(app)
    datePicker = DatePickerModel(app)
    clockPicker = ClockPickerModel(app)
    choice = ChoiceDialogModel(app)
    delete = DeleteDialogModel(app)
    licences = LicencesDialogModel(app)
    pages = PagesModel(app)
    sheet = SheetModel(app)
    voice = VoiceModel(app, pages: pages, sheet: sheet)
    app.router.onDialog { [weak self] in
      if let dialog = $0 { self?.model(of: dialog).opened() }
    }
    voice.opener = { [weak self] in self?.opener(of: $0) }
    voice.standing = { [weak self] in self?.announcements.map(\.text) ?? [] }
  }

  public var page: Page { app.router.page }
  public var dialog: Dialog? { app.router.dialog }
  /// The location notice above the panel; it is on the map screen alone.
  public var notice: NoticeModel { map.chrome.notice }

  /// The element of a page.
  public func root(of page: Page) -> Element {
    switch page {
    case .map: map.root
    case .settings: settings.root
    case .search: search.root
    case .customResolution: customResolution.root
    case .offlineMaps: offlineMaps.root
    }
  }

  public func model(of dialog: Dialog) -> any DialogModel {
    switch dialog {
    case .date: datePicker
    case .clock: clockPicker
    case .choice: choice
    case .deleteRegion: delete
    case .licences: licences
    }
  }

  /// What is on the screen: the page, and the dialog over it.
  public var roots: [Element] { [root(of: page)] + (dialog.map { [model(of: $0).root] } ?? []) }

  /// The shown element with an id, on the page or in the dialog.
  public func shown(_ id: TestID) -> Element? {
    roots.flatMap(\.shownTree).first { $0.id == id }
  }

  /// The platform's back: the swipe from the left edge (APPLE-3).
  public func back() { app.router.back() }

  /// A tap outside a dialog, or a swipe down: as its `Cancel` (decision I2).
  public func dismissDialog() { app.router.dismissDialog() }

  /// VoiceOver's escape, the two-finger Z: as the back arrow of the page, or the `Cancel` of an open dialog.
  /// false: there is nothing to go back from.
  @discardableResult
  public func escape() -> Bool {
    guard dialog != nil || page.up != nil else { return false }
    back()
    return true
  }

  /// What opened a dialog, where it still is.
  private func opener(of dialog: Dialog) -> TestID? {
    switch dialog {
    case .date: .dateButton
    case .clock: .selectedTime
    case .choice(let name): settings.row(of: name)?.id
    case .deleteRegion(let region): offlineMaps.delete(of: region)?.id
    case .licences: .aboutOpenSourceLicences
    }
  }

  /// The window has this size and these insets; at the start and at every change (VIEW-4).
  public func windowChanged(_ window: LayoutSize, insets: LayoutInsets) {
    map.scene.viewChanged(widthPt: window.width, heightPt: window.height)
    map.chrome.windowChanged(window, insets: insets)
  }
}
