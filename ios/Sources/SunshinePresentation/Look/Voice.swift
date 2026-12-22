// What VoiceOver is told beside the elements themselves (LOOK-5): that a page or a dialog has come or
// gone, with the element that its focus moves to, and the status messages, which a change of the
// screen at the same time does not swallow. The root's controller hands both to UIKit.
import SunshineCore
import SunshinePlatform
import SunshineState

/// A status message as it is read out.
public struct Speech: Sendable, Hashable {
  public var text: String
  /// The screen changes at this moment: what VoiceOver says of the new screen must not cut it off.
  public var isUrgent: Bool

  public init(text: String, isUrgent: Bool) {
    self.text = text
    self.isUrgent = isUrgent
  }
}

@MainActor public final class VoiceModel {
  /// The page or the dialog in front has changed and stands in its place, and the frame that shows it is
  /// drawn: VoiceOver's focus goes to the element with the id, or to the first one where that is nil.
  /// The messages have waited for it.
  public var onChange: (@MainActor (_ focus: TestID?, _ messages: [Speech]) -> Void)?
  /// What opened a dialog.
  var opener: @MainActor (Dialog) -> TestID? = { _ in nil }
  /// The status messages that stand on the screen now.
  var standing: @MainActor () -> [String] = { [] }

  /// How long after a change VoiceOver may still be about to speak of the new screen.
  static let changeMs: Int64 = 2000

  private let platform: Platform
  private let router: Router
  private let pages: PagesModel
  private let sheet: SheetModel
  private var page: Page
  private var dialog: Dialog?
  /// The change that VoiceOver has not been told of yet.
  private var due: (@MainActor () -> TestID?)?
  private var frame: Cancel?
  private var held: [String] = []
  private var changedAt: Instant?

  init(_ app: AppState, pages: PagesModel, sheet: SheetModel) {
    platform = app.platform
    router = app.router
    self.pages = pages
    self.sheet = sheet
    page = app.router.page
    dialog = app.router.dialog
    app.router.onPage { [weak self] in self?.pageChanged($0) }
    app.router.onDialog { [weak self] in self?.dialogChanged($0) }
    pages.onRest = { [weak self] in self?.tellAtRest() }
    sheet.onRest = { [weak self] in self?.tellAtRest() }
    app.router.onShutDown { [weak self] in self?.frame?.cancel() }
  }

  private func pageChanged(_ next: Page) {
    let last = page
    page = next
    change { next.depth > last.depth ? Self.first(on: next) : Self.opener(of: last) }
  }

  private func dialogChanged(_ next: Dialog?) {
    let last = dialog
    dialog = next
    change { [weak self] in next == nil ? last.flatMap { self?.opener($0) } : nil }
  }

  /// Where the focus begins on a page that opens: at its first element, its back arrow, but on `Search` in
  /// the field, which has the keyboard (FIND-1).
  private static func first(on page: Page) -> TestID? { page == .search ? .searchField : nil }

  /// What opens a page (VIEW-2).
  private static func opener(of page: Page) -> TestID? {
    switch page {
    case .map: nil
    case .settings: .settingsButton
    case .search: .coordinatesLabel
    case .customResolution: .settingCustomResolution
    case .offlineMaps: .settingsOfflineMaps
    }
  }

  /// `focus` is asked when VoiceOver is told: what is there then counts. A return after the system ended
  /// the app is a start, of which VoiceOver knows.
  private func change(_ focus: @escaping @MainActor () -> TestID?) {
    guard platform.system.screenReaderOn, !router.isRestoring else { return }
    due = focus
    tellAtRest()
  }

  private func tellAtRest() {
    guard due != nil, frame == nil, !pages.isMoving, !sheet.isMoving else { return }
    frame = platform.clock.onFrame { [weak self] in self?.tell() }
  }

  private func tell() {
    frame = nil
    // Another page or dialog is on its way already: its rest comes.
    guard let due, !pages.isMoving, !sheet.isMoving else { return }
    self.due = nil
    changedAt = platform.clock.now
    // One that another has replaced since is no longer true.
    let messages = standing().filter(held.contains).map { Speech(text: $0, isUrgent: true) }
    held = []
    onChange?(due(), messages)
  }

  /// What is read out now of status messages that have come. While the screen changes they wait for
  /// `onChange`.
  public func say(_ texts: [String]) -> [Speech] {
    if due != nil {
      held += texts
      return []
    }
    let isUrgent = changedAt.map { platform.clock.now - $0 < Self.changeMs } ?? false
    return texts.map { Speech(text: $0, isUrgent: isUrgent) }
  }
}
