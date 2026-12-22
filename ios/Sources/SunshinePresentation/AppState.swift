// What the screens show and operate: every part of the app that a model may use, as `AppGraph` has
// built them. A model takes the whole, so that a later package needs no change of `AppGraph`.
import Foundation
import SunshinePlatform
import SunshineState

@MainActor public struct AppState {
  public let platform: Platform
  public let settings: Settings
  public let connectivity: Connectivity
  public let mapTiles: MapTiles
  public let point: PointEngine
  public let overlay: OverlayEngine
  public let agreement: Agreement
  public let stats: Stats
  public let router: Router
  public let camera: CameraState
  public let gestures: MapGestures
  public let selection: Selection
  public let tape: TapeGestures
  public let location: LocationState
  public let search: SearchState
  public let regions: RegionsState
  /// The file `licences.json` (CFG-3).
  public let licences: Data

  public init(
    platform: Platform, settings: Settings, connectivity: Connectivity, mapTiles: MapTiles, point: PointEngine,
    overlay: OverlayEngine, agreement: Agreement, stats: Stats, router: Router, camera: CameraState,
    gestures: MapGestures, selection: Selection, tape: TapeGestures, location: LocationState, search: SearchState,
    regions: RegionsState, licences: Data
  ) {
    self.platform = platform
    self.settings = settings
    self.connectivity = connectivity
    self.mapTiles = mapTiles
    self.point = point
    self.overlay = overlay
    self.agreement = agreement
    self.stats = stats
    self.router = router
    self.camera = camera
    self.gestures = gestures
    self.selection = selection
    self.tape = tape
    self.location = location
    self.search = search
    self.regions = regions
    self.licences = licences
  }

  /// The back button of a page's top bar (VIEW-2).
  func backButton(_ id: TestID) -> Element {
    let button = Element(id, .button, name: "Back", symbol: "arrow_back")
    button.onActivate = { [router] in router.back() }
    return button
  }

  /// A line of text whose links open outside the app (VIEW-2).
  func linkLine(_ id: TestID, _ line: AttributionLine) -> LinkLineElement {
    let element = LinkLineElement(id, text: line.text, links: line.links)
    element.onOpen = { [platform] in platform.system.open($0) }
    return element
  }
}
