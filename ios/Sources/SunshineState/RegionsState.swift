// The offline regions, the area that could be added and the stored tiles (REG-2 to REG-7, KEEP-4).
// Stub: package 31 writes the body.
import Observation
import SunshineCore
import SunshineData
import SunshineEngine
import SunshinePlatform

/// The button `Download visible area` with its line (REG-3).
public enum DownloadOffer: Sendable, Hashable {
  case ready(widthKm: Double, heightKm: Double, mapTiles: Int, elevationTiles: Int, minutes: Int)
  case zoomIn
  case acrossMeridian
  case added
}

@MainActor @Observable public final class RegionsState: Service {
  /// Every region, the last added first.
  public private(set) var regions: [RegionProgress] = []
  public private(set) var isDownloading = false
  /// nil until the page has been opened.
  public private(set) var offer: DownloadOffer?
  /// The bytes of the stored tiles of each kind; nil until they are counted.
  public private(set) var sizes: [TileKind: Int64]?
  /// The map as it was when `Settings` opened (VIEW-3, REG-3).
  public private(set) var area: OverlayArea?

  @ObservationIgnored private let platform: Platform
  @ObservationIgnored private let downloader: RegionDownloader
  @ObservationIgnored private let tiles: TileStore
  @ObservationIgnored private let settings: Settings
  @ObservationIgnored private let camera: CameraState

  public init(
    platform: Platform, downloader: RegionDownloader, tiles: TileStore, settings: Settings, camera: CameraState
  ) {
    self.platform = platform
    self.downloader = downloader
    self.tiles = tiles
    self.settings = settings
    self.camera = camera
  }

  /// `Settings` opens over this area; also at a return (VIEW-4).
  public func settingsOpened(over area: OverlayArea) { self.area = area }

  /// The page `Offline maps` opens: a new offer, the sizes counted again.
  public func pageOpened() {}

  /// A tap on `Download visible area`.
  public func addArea() {}

  /// `Delete` in the dialog.
  public func delete(_ region: Int64) { downloader.delete(region) }

  /// `Clear browsed tiles`. `done`: whether all are gone (REG-7).
  public func clearBrowsed(_ done: @escaping @MainActor (Bool) -> Void) { tiles.clearBrowsed(done) }
}
