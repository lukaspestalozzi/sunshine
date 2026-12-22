// The page and the dialog in front (VIEW-1 to VIEW-3). Stub: package 18 writes the body.
import Observation
import SunshineData
import SunshinePlatform

public enum Page: String, Sendable, Codable, CaseIterable {
  case map
  case settings
  case search
  case customResolution
  case offlineMaps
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

  @ObservationIgnored private let changes = Observers<Page>()
  @ObservationIgnored private let dialogs = Observers<Dialog?>()

  public init() {}

  public func open(_ p: Page) { show(p) }

  /// One level up; closes an open dialog first. On the map it does nothing: iOS has no back there.
  public func back() {
    if dialog != nil { return dismissDialog() }
    switch page {
    case .map: return
    case .settings, .search: show(.map)
    case .customResolution, .offlineMaps: show(.settings)
    }
  }

  public func present(_ d: Dialog) { show(dialog: d) }
  public func dismissDialog() { show(dialog: nil) }

  /// Puts back what a return restores (VIEW-4), before anything draws.
  public func restore(page: Page, dialog: Dialog?) {
    show(page)
    show(dialog: dialog)
  }

  /// Calls `f` with the new page after every change of the page.
  public func onPage(_ f: @escaping @MainActor (Page) -> Void) { changes.add(f) }

  /// Calls `f` after every change of the dialog.
  public func onDialog(_ f: @escaping @MainActor (Dialog?) -> Void) { dialogs.add(f) }

  public func shutDown() {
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
