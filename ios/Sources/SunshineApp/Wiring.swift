// Who hears of what: the state (the camera, the selection, the pages, the network) moves the
// engines (INFO-1, INFO-2, INFO-8, OVL-6, OVL-7, VIEW-3). The engines decide what a cause means for
// them; the same call again changes nothing.
import SunshineCore
import SunshineData
import SunshineEngine
import SunshineState

@MainActor final class Wiring {
  private var page = Page.map

  func connect(_ app: AppGraph) {
    // Every closure holds the graph weakly: the services outlive no graph.
    app.camera.onMove { [weak app] in app?.point.moved(to: $0.centre) }
    app.camera.onRest { [weak app] camera in
      guard let app else { return }
      app.point.rested(at: camera.centre)
      Self.showOverlay(app)
    }
    app.selection.onChange { [weak app] in
      guard let app else { return }
      app.point.select(day: app.selection.day)
      Self.showOverlay(app)
    }
    app.settings.observe { [weak app] in
      guard let app else { return }
      app.agreement.isOn = app.settings.values.debugAgreement
      Self.showOverlay(app)
    }
    app.connectivity.onChange { [weak app] isOnline in
      guard let app, isOnline else { return }
      app.point.networkReturned()
      app.overlay.networkReturned()
    }
    app.gestures.onGesture { [weak app] in app?.startView.cancelPendingMove() }
    app.router.onPage { [weak self, weak app] in
      guard let self, let app else { return }
      changed(to: $0, app)
    }
    app.agreement.isOn = app.settings.values.debugAgreement
  }

  /// `Search` and `Settings` work on the map as it was when they were opened (VIEW-3).
  private func changed(to next: Page, _ app: AppGraph) {
    let last = page
    page = next
    if last == .search { app.search.closed() }
    if last == .map { app.startView.store() }
    switch next {
    case .search: app.search.opened(over: app.camera.area)
    case .settings where last == .map: app.regions.settingsOpened(over: app.camera.area)
    case .offlineMaps: app.regions.pageOpened()
    default: break
    }
  }

  private static func showOverlay(_ app: AppGraph) {
    guard app.selection.overlay == .sunShade else { return app.overlay.hide() }
    guard app.camera.isAtRest, app.camera.widthPt > 0 else { return }
    app.overlay.show(
      area: app.camera.area, day: app.selection.day, resolution: app.settings.values.resolution,
      selected: app.selection.selected)
  }
}
