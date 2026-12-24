// What a return after the system ended the app puts back (VIEW-4, design D5.6).
import SunshineCore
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
    // A motion that still runs counts as ended, as for the last view.
    return SavedState(
      page: router.page, dialog: router.dialog, camera: camera.destination, selected: selection.selected,
      overlay: selection.overlay, pageArea: area,
      pickedDate: router.dialog == .date ? screen.datePicker.date : nil,
      pickedTime: router.dialog == .clock ? screen.clockPicker.time : nil)
  }

  /// Puts back a saved state, before anything draws.
  func restore(_ saved: SavedState) {
    camera.set(saved.camera, animated: false)
    selection.restore(selected: saved.selected, overlay: saved.overlay)
    // A page works on the area that it had, not on the map's, which has no size yet: those under
    // `Settings` read it as they open, the other two are told once more.
    let area = saved.pageArea ?? camera.area
    if saved.page.up == .settings { regions.settingsOpened(over: area) }
    router.restore(page: saved.page, dialog: saved.dialog)
    if saved.page == .settings { regions.settingsOpened(over: area) }
    if saved.page == .search { search.opened(over: area) }
    // The dialogs opened with the selected time.
    if saved.dialog == .date, let date = saved.pickedDate { screen.datePicker.pick(date) }
    if saved.dialog == .clock, let time = saved.pickedTime { screen.clockPicker.pick(time) }
    // Only a launch shows the attribution by itself (STATE-3).
    screen.map.chrome.topCard.attribution.collapse()
  }
}
