// The app: every service, built once in a fixed order from the platform, and the screen over them
// (design D4.6). A new `AppGraph` is a new app: nothing of the app lives outside it (D6.5).
import Foundation
import SunshineCore
import SunshineData
import SunshineEngine
import SunshinePlatform
import SunshinePresentation
import SunshineState

/// How the app begins (design D5.6).
public enum Start: Sendable {
  /// The user opened it (VIEW-5).
  case launch
  /// The system ended it in the background and brings it back (VIEW-4).
  case `return`(SavedState)
}

@MainActor public final class AppGraph {
  public let platform: Platform

  // The data (D4.2).
  public let databases: Databases
  public let settings: Settings
  public let connectivity: Connectivity
  public let scheduler: Scheduler
  public let tiles: TileStore
  public let elevation: ElevationStore
  public let mapTiles: MapTiles
  public let photon: Photon
  public let places: Places
  public let regionRecords: Regions

  // The engine (D4.3).
  public let overrides: Overrides
  public let compute: Compute
  public let altitude: PointAltitude
  public let point: PointEngine
  public let overlay: OverlayEngine
  public let agreement: Agreement
  public let stats: Stats
  public let works: Works
  public let downloader: RegionDownloader

  // The state (D4.4).
  public let router: Router
  public let camera: CameraState
  public let gestures: MapGestures
  public let selection: Selection
  public let tape: TapeGestures
  public let location: LocationState
  public let startView: StartView
  public let search: SearchState
  public let regions: RegionsState
  public let keepScreenOn: KeepScreenOn

  /// What the screen shows (D4.5).
  public let screen: ScreenModel

  private let wiring: Wiring
  /// In the order in which they were built: a service uses only those before it.
  private let services: [any Service]
  private var isShutDown = false

  /// Builds every service, and reads the settings before anything draws (STATE-4). Nothing moves,
  /// computes or asks before `start`. `licences`: the bundled file `licences.json` (CFG-3).
  public init(platform: Platform, licences: Data = Data()) {
    self.platform = platform

    settings = Settings(platform: platform)
    databases = Databases(platform: platform)
    connectivity = Connectivity(platform: platform)
    scheduler = Scheduler(platform: platform)
    tiles = TileStore(platform: platform, database: databases.tiles)
    elevation = ElevationStore(platform: platform, tiles: tiles, scheduler: scheduler, connectivity: connectivity)
    mapTiles = MapTiles(platform: platform, tiles: tiles, scheduler: scheduler, connectivity: connectivity)
    photon = Photon(platform: platform, scheduler: scheduler)
    places = Places(platform: platform, database: databases.places)
    regionRecords = Regions(platform: platform, database: databases.tiles)

    overrides = Overrides(platform: platform)
    compute = Compute(platform: platform)
    stats = Stats(elevation: elevation)
    altitude = PointAltitude(platform: platform, compute: compute, elevation: elevation)
    point = PointEngine(
      platform: platform, compute: compute, elevation: elevation, overrides: overrides, altitude: altitude,
      stats: stats)
    overlay = OverlayEngine(
      platform: platform, compute: compute, elevation: elevation, connectivity: connectivity, stats: stats)
    agreement = Agreement(platform: platform, compute: compute, elevation: elevation, overlay: overlay)
    works = Works(platform: platform, compute: compute, elevation: elevation, point: point, overlay: overlay)
    downloader = RegionDownloader(
      platform: platform, records: regionRecords, tiles: tiles, scheduler: scheduler, connectivity: connectivity)

    router = Router()
    camera = CameraState(platform: platform)
    gestures = MapGestures(platform: platform, camera: camera)
    selection = Selection(platform: platform, settings: settings)
    tape = TapeGestures(platform: platform, selection: selection)
    location = LocationState(platform: platform, settings: settings, camera: camera, router: router)
    startView = StartView(platform: platform, settings: settings, camera: camera, location: location)
    search = SearchState(
      platform: platform, photon: photon, places: places, settings: settings, connectivity: connectivity,
      camera: camera, startView: startView, router: router)
    regions = RegionsState(
      platform: platform, downloader: downloader, tiles: tiles, settings: settings, camera: camera)
    keepScreenOn = KeepScreenOn(platform: platform, settings: settings, router: router)

    screen = ScreenModel(
      AppState(
        platform: platform, settings: settings, connectivity: connectivity, mapTiles: mapTiles, point: point,
        overlay: overlay, agreement: agreement, stats: stats, router: router, camera: camera, gestures: gestures,
        selection: selection, tape: tape, location: location, search: search, regions: regions, licences: licences))

    services = [
      settings, connectivity, scheduler, tiles, elevation, mapTiles, photon, places, regionRecords, compute, stats,
      altitude, point, overlay, agreement, works, downloader, router, camera, gestures, selection, tape, location,
      startView, search, regions, keepScreenOn,
    ]
    wiring = Wiring()
    wiring.connect(self)
  }

  /// Begins the app, once: a launch at its start view and the current time, or a return to where the
  /// user was.
  public func start(_ how: Start) {
    switch how {
    case .launch:
      selection.now()
      startView.launch()
    case .return(let saved):
      restore(saved)
    }
    location.start()
    downloader.resume()
  }

  /// The app goes to the background: stores the last view and gives what a return needs.
  public func enteredBackground() -> SavedState {
    startView.store()
    for service in services { service.enteredBackground() }
    return savedState()
  }

  /// The app is in front again. The zone is read again first (CLOCK-1).
  public func enteredForeground() {
    platform.clock.refreshZone()
    for service in services { service.enteredForeground() }
  }

  /// The system is short of memory (decision I15).
  public func memoryWarning() {
    for service in services { service.memoryWarning() }
  }

  /// Ends the app: stops the timers, requests and jobs, the last built first, and closes the
  /// databases. `done` comes when no file is open. The graph is of no use afterwards.
  public func shutDown(_ done: @escaping @MainActor () -> Void) {
    guard !isShutDown else { return platform.tasks.main("shut down", done) }
    isShutDown = true
    for service in services.reversed() { service.shutDown() }
    databases.close(done)
  }
}
