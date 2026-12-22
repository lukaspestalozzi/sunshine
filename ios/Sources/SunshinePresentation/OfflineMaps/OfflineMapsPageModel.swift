// The page `Offline maps` (REG-2, REG-3, REG-6, KEEP-4): the area that can be added, the regions and
// the storage used, as `RegionsState` has them.
import Observation
import SunshineCore
import SunshineState

/// A region of the list.
@MainActor @Observable public final class RegionRow: Element {
  @ObservationIgnored public let title: Element
  @ObservationIgnored public let status: Element
  @ObservationIgnored public let delete: Element

  /// The n-th region, from 1.
  public init(_ n: Int) {
    title = Element(.regionName(n), .text)
    status = Element(.regionStatus(n), .text)
    delete = Element(.regionDelete(n), .button, name: "Delete region", symbol: "delete")
    super.init(.region(n), .group)
    children = [title, status, delete]
  }
}

@MainActor @Observable public final class OfflineMapsPageModel {
  public let root: Element
  public let back: Element
  public let title = Element(.offlineTitle, .heading, text: "Offline maps")
  public let download = Element(.downloadButton, .button, text: "Download visible area")
  public let info = Element(.downloadInfo, .text)
  public let regionsHeading = Element(.regionsHeading, .heading, text: "Regions")
  public let noRegions = Element(.noRegions, .text, text: "No offline regions yet")
  /// The regions, the last added first; filled while the page is closed too.
  public let regions = ListElement<RegionRow>(.unnamed)
  public let mapStorage = Element(.storageMap, .text)
  public let elevationStorage = Element(.storageElevation, .text)

  @ObservationIgnored private let app: AppState

  public init(_ app: AppState) {
    self.app = app
    back = app.backButton(.offlineBack)
    root = Element(.offlinePage, .page)
    root.children = [
      back, title, download, info, regionsHeading, noRegions, regions, mapStorage, elevationStorage,
    ]
    download.onActivate = { [app] in app.regions.addArea() }
    follow(app.platform.tasks, "offline maps") { [weak self] in self?.show() }
    // The names follow the format, which is no observable state.
    app.settings.observe { [weak self] in self?.showRegions() }
  }

  private func show() {
    let offer = app.regions.offer
    download.isEnabled = offer?.isReady == true
    info.text = offer?.line ?? Self.loading
    // What the tap did is a status message; the line that comes with the page is none (LOOK-5).
    info.isAnnounced = offer == .added
    showRegions()
    let sizes = app.regions.sizes
    mapStorage.text = "Map tiles: \(sizes.map { mebibytesText($0[.map] ?? 0) } ?? Self.loading)"
    elevationStorage.text = "Elevation tiles: \(sizes.map { mebibytesText($0[.elevation] ?? 0) } ?? Self.loading)"
  }

  /// The delete button of a region; nil: the region has gone.
  func delete(of region: Int64) -> Element? {
    zip(regions.rows, app.regions.regions).first { $1.id == region }?.0.delete
  }

  /// A row for each region: a row keeps its place while the region in it changes.
  private func showRegions() {
    let shown = app.regions.regions
    var rows = regions.rows
    if rows.count != shown.count {
      rows = Array(rows.prefix(shown.count))
      while rows.count < shown.count { rows.append(RegionRow(rows.count + 1)) }
      regions.rows = rows
    }
    for (row, region) in zip(rows, shown) {
      row.title.text = app.name(of: region)
      row.status.text = region.status.line
      row.delete.onActivate = { [app] in app.router.present(.deleteRegion(region.id)) }
    }
    noRegions.isShown = app.regions.areRead && shown.isEmpty
  }

  /// What stands in place of a value that is not known yet (STATE-1).
  private static let loading = "…"
}
