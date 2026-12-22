// The search page's text, its results and the recent entries (FIND-1 to FIND-8). Stub: package 25
// writes the body.
import Observation
import SunshineCore
import SunshineData
import SunshineEngine
import SunshinePlatform

/// An entry of the search page's list.
public struct SearchEntry: Sendable, Hashable {
  public enum Kind: Sendable, Hashable {
    case place(Place)
    case coordinates(LatLon)
    /// A recent text: choosing it puts it into the field.
    case text(String)
  }

  public var kind: Kind
  public var title: String
  public var line: String
  /// Metres from the map centre at the page's opening; nil: not shown.
  public var distance: Double?

  public init(kind: Kind, title: String, line: String, distance: Double?) {
    self.kind = kind
    self.title = title
    self.line = line
    self.distance = distance
  }
}

/// FIND-3.
public enum SearchNotice: Sendable, Hashable {
  case offline
  case searching
  case unavailable
}

@MainActor @Observable public final class SearchState: Service {
  public private(set) var text = ""
  public private(set) var entries: [SearchEntry] = []
  /// Whether the entries are the recent ones, under their heading.
  public private(set) var showsRecent = true
  public private(set) var notice: SearchNotice?
  public private(set) var noneFound = false
  /// The map as it was when the page opened (VIEW-3).
  public private(set) var area: OverlayArea?

  @ObservationIgnored private let platform: Platform
  @ObservationIgnored private let photon: Photon
  @ObservationIgnored private let places: Places
  @ObservationIgnored private let settings: Settings
  @ObservationIgnored private let connectivity: Connectivity
  @ObservationIgnored private let camera: CameraState
  @ObservationIgnored private let startView: StartView
  @ObservationIgnored private let router: Router

  public init(
    platform: Platform, photon: Photon, places: Places, settings: Settings, connectivity: Connectivity,
    camera: CameraState, startView: StartView, router: Router
  ) {
    self.platform = platform
    self.photon = photon
    self.places = places
    self.settings = settings
    self.connectivity = connectivity
    self.camera = camera
    self.startView = startView
    self.router = router
  }

  /// The page opens over this area, with an empty field; also at a return (VIEW-4).
  public func opened(over area: OverlayArea) { self.area = area }

  /// The page closes without a choice: records the text (FIND-8).
  public func closed() {}

  public func type(_ text: String) { self.text = text }

  public func choose(_ entry: SearchEntry) {}

  /// `Clear saved places`. `done`: whether all are gone (CFG-2).
  public func clearSaved(_ done: @escaping @MainActor (Bool) -> Void) { places.clear(done) }
}
