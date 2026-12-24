// The search page's text, its results and the recent entries (FIND-1 to FIND-8). Every change of the
// text or of the network begins anew: what the one before still awaited counts for nothing.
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

  @ObservationIgnored private let changes = Observers<Void>()
  @ObservationIgnored private var isOpen = false
  /// Whether the page closes by a choice: then its text is not recorded.
  @ObservationIgnored private var hasChosen = false
  /// The recent entries as they were when the page opened.
  @ObservationIgnored private var recent: [RecentEntry] = []
  /// Counts the changes that began the work anew: what an older one awaited is dropped.
  @ObservationIgnored private var turn = 0
  @ObservationIgnored private var pause: Cancel?
  @ObservationIgnored private var request: Cancel?
  /// What the text would be asked for if the internet were there; nil also where a saved answer is there
  /// for its return: such a text takes no turn of the checks.
  @ObservationIgnored private var waiting: (query: String, bias: LatLon)?

  /// From the last change of the text to the request (FIND-2; overview decision 4).
  nonisolated static let pauseMs: Int64 = 300
  /// The fewest characters that are searched online (FIND-2).
  nonisolated static let onlineLength = 3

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
    connectivity.onChange { [weak self] _ in
      guard let self, isOpen else { return }
      networkChanged()
    }
    connectivity.onCheck(.search) { [weak self] in self?.askWhileOffline() ?? .needsNothing }
  }

  /// Calls `f` after every change of what the page shows.
  public func onChange(_ f: @escaping @MainActor () -> Void) { changes.add(f) }

  /// The page opens over this area, with an empty field; also at a return (VIEW-4).
  public func opened(over area: OverlayArea) {
    self.area = area
    isOpen = true
    hasChosen = false
    text = ""
    recent = []
    entries = []
    handle()
    places.recent { [weak self] in
      guard let self, isOpen else { return }
      recent = $0
      if showsRecent { showRecent() }
      changes.tell()
    }
  }

  /// The page closes. Without a choice it records the text (FIND-8).
  public func closed() {
    guard isOpen else { return }
    isOpen = false
    stop()
    if !hasChosen, !collapsedWhitespace(text).isEmpty { places.record(.text(text)) }
  }

  public func type(_ text: String) {
    guard isOpen, text != self.text else { return }
    self.text = text
    handle()
  }

  /// A place or coordinates move the map and close the page; a recent text goes into the field, as if
  /// typed (FIND-7, FIND-8).
  public func choose(_ entry: SearchEntry) {
    guard isOpen else { return }
    let zoom = camera.destination.zoom
    switch entry.kind {
    case .text(let text): return type(text)
    case .place(let place):
      places.record(.place(place))
      let view = (camera.widthPt, camera.heightPt)
      show(place.position, SunshineCore.zoom(for: place, currentZoom: zoom, viewPt: view))
    case .coordinates(let position):
      show(position, min(max(zoom, 13), 17))
    }
  }

  /// `Clear saved places`. `done`: whether all are gone (CFG-2).
  public func clearSaved(_ done: @escaping @MainActor (Bool) -> Void) { places.clear(done) }

  public func shutDown() {
    isOpen = false
    stop()
    changes.removeAll()
  }

  /// The camera is there before the map shows again: no frame has the old one.
  private func show(_ centre: LatLon, _ zoom: Double) {
    hasChosen = true
    startView.cancelPendingMove()
    camera.set(Camera(centre: centre, zoom: zoom), animated: false)
    router.open(.map)
  }

  // MARK: Finding (FIND-2 to FIND-5)

  private func stop() {
    turn += 1
    pause?.cancel()
    request?.cancel()
    (pause, request, waiting) = (nil, nil, nil)
  }

  private func networkChanged() {
    // The request that found the internet again goes on: its answer is the one of the text.
    guard connectivity.isOnline, request != nil else { return handle() }
    notice = .searching
    noneFound = false
    changes.tell()
  }

  /// No internet seems to be there: asks for the text as it stands, one request at a time
  /// (decision I7).
  private func askWhileOffline() -> Asked {
    guard isOpen, let waiting else { return .needsNothing }
    guard request == nil else { return .underway }
    ask(waiting.query, waiting.bias)
    return .sent
  }

  /// Begins anew with the text and the network as they are now.
  private func handle() {
    stop()
    defer { changes.tell() }
    let query = collapsedWhitespace(text)
    let isOnline = connectivity.isOnline
    notice = isOnline ? nil : .offline
    noneFound = false
    if query.isEmpty {
      showsRecent = true
      return showRecent()
    }
    // Results of the text before stay until the new ones are there, moments later; recent entries do not.
    if showsRecent { entries = [] }
    showsRecent = false
    if let typed = parseCoordinates(query) {
      let kind = SearchEntry.Kind.coordinates(typed.position)
      entries = [
        SearchEntry(kind: kind, title: typed.title, line: "coordinates", distance: distance(to: typed.position))
      ]
      return
    }
    guard let area else { return }
    let turn = turn
    places.matching(query, near: area.centre) { [weak self] in
      guard let self, turn == self.turn else { return }
      show($0)
      noneFound = entries.isEmpty && !isOnline
      changes.tell()
    }
    guard query.count >= Self.onlineLength else { return }
    pause = platform.clock.after(Self.pauseMs, "search pause") { [weak self] in
      guard let self else { return }
      pause = nil
      find(query, area.centre)
    }
  }

  /// A saved answer that may be reused, else a request; without internet the text waits for one. A saved
  /// answer is not shown offline (FIND-5), and nothing has to be asked for then.
  private func find(_ query: String, _ bias: LatLon) {
    let turn = turn
    let maxAge = Int64(settings.values.reuseSearchesHours) * 3_600_000
    places.answer(to: query, bias: bias, maxAgeMs: maxAge) { [weak self] saved in
      guard let self, turn == self.turn else { return }
      guard connectivity.isOnline else {
        if saved == nil { waiting = (query, bias) }
        return
      }
      if let saved { answered(saved) } else { ask(query, bias) }
      changes.tell()
    }
  }

  private func ask(_ query: String, _ bias: LatLon) {
    let wasOffline = !connectivity.isOnline
    if !wasOffline { notice = .searching }
    let turn = turn
    request = photon.search(query, bias: bias) { [weak self] result in
      guard let self, turn == self.turn else { return }
      request = nil
      switch result {
      case .success(let found):
        places.save(answer: found, to: query, bias: bias, receivedAt: platform.clock.now)
        answered(found)
      case .failure where wasOffline:
        // Nothing has changed, unless the internet came back meanwhile: then the text is handled again.
        if connectivity.isOnline { handle() }
        return
      case .failure(let why):
        // The saved places stay. The failure can come just before the word that the network is gone.
        notice = why == .offline ? .offline : .unavailable
        noneFound = entries.isEmpty
      }
      changes.tell()
    }
  }

  /// An answer takes the place of the saved matches, also an empty one (FIND-4).
  private func answered(_ places: [Place]) {
    notice = nil
    show(mergeAndCap(places))
    noneFound = entries.isEmpty
  }

  private func show(_ places: [Place]) { entries = places.map(entry) }

  private func showRecent() {
    entries = recent.map {
      switch $0 {
      case .place(let place): entry(place)
      case .text(let text): SearchEntry(kind: .text(text), title: text, line: "search", distance: nil)
      }
    }
  }

  private func entry(_ place: Place) -> SearchEntry {
    SearchEntry(kind: .place(place), title: place.title, line: place.line, distance: distance(to: place.position))
  }

  private func distance(to position: LatLon) -> Double? { area.map { distanceMetres($0.centre, position) } }
}
