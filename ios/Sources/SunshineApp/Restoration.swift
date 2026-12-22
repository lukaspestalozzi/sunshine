// What a return after the system ended the app puts back (VIEW-4, design D5.6). Stub: package 33
// completes it.
import SunshineEngine
import SunshineState

extension AppGraph {
  /// Where the user is now; it changes nothing.
  public func savedState() -> SavedState {
    let area: OverlayArea? =
      switch router.page {
      case .map: nil
      case .search: search.area
      case .settings, .customResolution, .offlineMaps: regions.area
      }
    return SavedState(
      page: router.page, dialog: router.dialog, camera: camera.camera, selected: selection.selected,
      overlay: selection.overlay, pageArea: area)
  }

  /// Puts back a saved state, before anything draws.
  func restore(_ saved: SavedState) {
    camera.set(saved.camera, animated: false)
    selection.restore(selected: saved.selected, overlay: saved.overlay)
    router.restore(page: saved.page, dialog: saved.dialog)
    guard let area = saved.pageArea else { return }
    switch saved.page {
    case .map: break
    case .search: search.opened(over: area)
    case .settings, .customResolution, .offlineMaps: regions.settingsOpened(over: area)
    }
  }
}
