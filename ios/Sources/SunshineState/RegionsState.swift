// The offline regions, the area that could be added and the stored tiles (REG-2 to REG-7, KEEP-4).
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
  /// Whether the regions have been read: only then an empty list says that there is none.
  public private(set) var areRead = false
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
  /// The tiles of the area of an offer that is `ready`.
  @ObservationIgnored private var plan: RegionPlan?
  @ObservationIgnored private var planning: Cancel?
  /// The sizes follow the downloads and deletions from the first opening of the page on.
  @ObservationIgnored private var countsSizes = false

  public init(
    platform: Platform, downloader: RegionDownloader, tiles: TileStore, settings: Settings, camera: CameraState
  ) {
    self.platform = platform
    self.downloader = downloader
    self.tiles = tiles
    self.settings = settings
    self.camera = camera
    downloader.observe { [weak self] in self?.downloaderChanged() }
  }

  /// `Settings` opens over this area; also at a return (VIEW-4).
  public func settingsOpened(over area: OverlayArea) { self.area = area }

  /// The page `Offline maps` opens: a new offer, the sizes counted again.
  public func pageOpened() {
    makeOffer()
    countsSizes = true
    downloader.refresh()
    countSizes()
  }

  /// A tap on `Download visible area`.
  public func addArea() {
    guard case .ready = offer, let area, let plan else { return }
    let before = offer
    offer = .added
    self.plan = nil
    downloader.add(area: area, plan: plan) { [weak self] isAdded in
      // Nothing was added: the button stays what it was.
      guard let self, !isAdded, offer == .added else { return }
      offer = before
      self.plan = plan
    }
  }

  /// `Delete` in the dialog.
  public func delete(_ region: Int64) { downloader.delete(region) }

  /// `Clear browsed tiles`. `done`: whether all are gone (REG-7).
  public func clearBrowsed(_ done: @escaping @MainActor (Bool) -> Void) {
    tiles.clearBrowsed { [weak self] isDone in
      done(isDone)
      self?.countSizes()
    }
  }

  public func shutDown() { planning?.cancel() }

  private func makeOffer() {
    planning?.cancel()
    plan = nil
    offer = nil
    guard let area else { return }
    guard area.mapZoom >= RegionPlan.minimumMapZoom else {
      offer = .zoomIn
      return
    }
    // Up to some 30 000 tiles: not on the main thread while the page comes in.
    planning = platform.tasks.compute(
      "plan a region", .selected,
      { _ in
        regionPlan(centre: area.centre, mapZoom: area.mapZoom, widthPt: area.widthPt, heightPt: area.heightPt)
      },
      then: { [weak self] plan in
        guard let self else { return }
        self.plan = plan
        offer = plan.map { Self.ready($0, latitude: area.centre.lat) } ?? .acrossMeridian
      })
  }

  private static func ready(_ plan: RegionPlan, latitude: Double) -> DownloadOffer {
    let estimate = regionEstimate(plan, latitude: latitude)
    return .ready(
      widthKm: estimate.widthKm, heightKm: estimate.heightKm, mapTiles: plan.mapTiles.count,
      elevationTiles: plan.elevationTiles.count, minutes: estimate.minutes)
  }

  private func downloaderChanged() {
    if regions != downloader.regions { regions = downloader.regions }
    if areRead != downloader.areRead { areRead = downloader.areRead }
    if isDownloading != downloader.isDownloading { isDownloading = downloader.isDownloading }
    countSizes()
  }

  private func countSizes() {
    guard countsSizes else { return }
    tiles.sizes { [weak self] in
      if self?.sizes != $0 { self?.sizes = $0 }
    }
  }
}
