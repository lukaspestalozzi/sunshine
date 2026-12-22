// Who hears of what: the state (the camera, the selection, the pages, the network) moves the
// engines (INFO-1, INFO-2, INFO-8, OVL-6, OVL-7, VIEW-3). The engines decide what a cause means for
// them; the same call again changes nothing.
import SunshineCore
import SunshineData
import SunshineEngine
import SunshineState

@MainActor final class Wiring {
  private var page = Page.map
  /// The limit that the tile store has been given.
  private var browsedLimitMiB: Int?

  func connect(_ app: AppGraph) {
    // Every closure holds the graph weakly: the services outlive no graph.
    app.camera.onMove { [weak app] in
      app?.point.moved(to: $0.centre)
      app?.overlay.cameraMoves()
    }
    app.camera.onRest { [weak app] camera in
      guard let app else { return }
      app.point.rested(at: camera.centre)
      Self.showOverlay(app)
    }
    app.selection.onChange { [weak app] in
      guard let app else { return }
      app.point.select(day: app.selection.day, at: app.selection.selected)
      Self.showOverlay(app)
    }
    app.settings.observe { [weak self, weak app] in
      guard let self, let app else { return }
      limitBrowsedTiles(app)
      app.agreement.isOn = app.settings.values.debugAgreement
      Self.showOverlay(app)
    }
    app.connectivity.onChange { [weak app] isOnline in
      guard let app, isOnline else { return }
      app.point.networkReturned()
      app.overlay.networkReturned()
    }
    app.connectivity.isAwaited = { [weak app] in app.map(Self.awaitsInternet) ?? false }
    app.downloader.observe { [weak app] in app?.connectivity.needChanged() }
    app.gestures.onGesture { [weak app] in app?.startView.cancelPendingMove() }
    app.router.onPage { [weak self, weak app] in
      guard let self, let app else { return }
      changed(to: $0, app)
    }
    app.point.select(day: app.selection.day, at: app.selection.selected)
    app.agreement.isOn = app.settings.values.debugAgreement
    limitBrowsedTiles(app)
  }

  /// `Browsed tiles limit` (CFG-1): a lower one removes tiles at once (REG-7).
  private func limitBrowsedTiles(_ app: AppGraph) {
    let limit = app.settings.values.browsedLimitMiB
    guard limit != browsedLimitMiB else { return }
    browsedLimitMiB = limit
    app.tiles.setLimit(mib: limit)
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
    app.connectivity.needChanged()
  }

  /// The map's tiles, the search's text (NETW-8) and a region (REG-5) go on when the internet is back; on
  /// the other pages nothing does.
  private static func awaitsInternet(_ app: AppGraph) -> Bool {
    if [.map, .search].contains(app.router.page) { return true }
    return app.downloader.regions.contains { if case .waitingForNetwork = $0.status { true } else { false } }
  }

  private static func showOverlay(_ app: AppGraph) {
    guard app.selection.overlay == .sunShade else { return app.overlay.hide() }
    guard app.camera.isAtRest, app.camera.widthPt > 0 else { return }
    app.overlay.show(
      area: app.camera.area, day: app.selection.day, resolution: app.settings.values.resolution,
      selected: app.selection.selected)
  }
}
