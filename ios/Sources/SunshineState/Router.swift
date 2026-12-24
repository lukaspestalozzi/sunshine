// The page and the dialog in front, and the way back (VIEW-1 to VIEW-3). What moves while they change
// is the page host's and the sheet host's (`SunshinePresentation/Look/`).
import Observation
import SunshineData
import SunshinePlatform

public enum Page: String, Sendable, Codable, CaseIterable {
  case map
  case settings
  case search
  case customResolution
  case offlineMaps

  /// Where Back leads: one level up; nil on the map (VIEW-2).
  public var up: Page? {
    switch self {
    case .map: nil
    case .settings, .search: .map
    case .customResolution, .offlineMaps: .settings
    }
  }

  /// How many levels it lies above the map.
  public var depth: Int { up.map { $0.depth + 1 } ?? 0 }
}

public enum Dialog: Sendable, Codable, Equatable {
  case date
  case clock
  case choice(SettingName)
  case deleteRegion(Int64)
  case licences
}

@MainActor @Observable public final class Router: Service {
  public private(set) var page = Page.map
  public private(set) var dialog: Dialog?
  /// While `restore` tells its observers: what they show is where the user was, no answer to a tap, so
  /// nothing moves (VIEW-4, LOOK-4).
  @ObservationIgnored public private(set) var isRestoring = false

  @ObservationIgnored private let changes = Observers<Page>()
  @ObservationIgnored private let dialogs = Observers<Dialog?>()
  @ObservationIgnored private let ends = Observers<Void>()

  public init() {}

  /// Opens a page; an open dialog closes.
  public func open(_ p: Page) { show(p) }

  /// One level up; closes an open dialog first. On the map it does nothing: iOS has no back there.
  public func back() {
    if dialog != nil { return dismissDialog() }
    if let up = page.up { show(up) }
  }

  public func present(_ d: Dialog) { show(dialog: d) }
  public func dismissDialog() { show(dialog: nil) }

  /// Puts back what a return restores (VIEW-4), before anything draws.
  public func restore(page: Page, dialog: Dialog?) {
    isRestoring = true
    defer { isRestoring = false }
    show(page)
    show(dialog: dialog)
  }

  /// Calls `f` with the new page after every change of the page.
  public func onPage(_ f: @escaping @MainActor (Page) -> Void) { changes.add(f) }

  /// Calls `f` after every change of the dialog.
  public func onDialog(_ f: @escaping @MainActor (Dialog?) -> Void) { dialogs.add(f) }

  /// Calls `f` when the app ends: what moves with the page or the dialog stops.
  public func onShutDown(_ f: @escaping @MainActor () -> Void) { ends.add { f() } }

  public func shutDown() {
    ends.tell(())
    ends.removeAll()
    changes.removeAll()
    dialogs.removeAll()
  }

  private func show(_ p: Page) {
    show(dialog: nil)
    guard page != p else { return }
    page = p
    changes.tell(p)
  }

  private func show(dialog d: Dialog?) {
    guard dialog != d else { return }
    dialog = d
    dialogs.tell(d)
  }
}
