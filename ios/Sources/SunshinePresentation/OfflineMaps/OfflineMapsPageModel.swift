// The page `Offline maps` (REG-2, REG-3, REG-6, KEEP-4). Stub: package 32 writes the body.
import Observation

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
  public let regions = ListElement<RegionRow>(.unnamed)
  public let mapStorage = Element(.storageMap, .text, text: "Map tiles: 0 MiB")
  public let elevationStorage = Element(.storageElevation, .text, text: "Elevation tiles: 0 MiB")

  @ObservationIgnored private let app: AppState

  public init(_ app: AppState) {
    self.app = app
    back = app.backButton(.offlineBack)
    root = Element(.offlinePage, .page)
    root.children = [
      back, title, download, info, regionsHeading, noRegions, regions, mapStorage, elevationStorage,
    ]
    download.isEnabled = false
    download.onActivate = { [app] in app.regions.addArea() }
  }
}
