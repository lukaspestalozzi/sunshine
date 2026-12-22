import Foundation
import SunshineAgent
import SunshineCore
import SunshinePlatform

/// What the steps of STEPS 6.4 and 6.5 state of the simulated device: its location, and what the
/// app's storage holds before a launch. Trust-critical (QA-8).
extension World {
  // MARK: Location (25 to 29, 203)

  /// Step 26: the device's own privacy setting where there is one, and the seam, which is what the app
  /// under test reads.
  func setLocationAccess(_ access: LocationAccessState) async throws {
    try await device.system.setLocationAccess(access)
    try await tell(access.seam)
  }

  /// Step 29.
  func answerLocationDialog(_ answer: LocationDialogAnswer) async throws {
    try await device.system.answerLocationDialog(answer)
    try await tell(answer.access.seam)
  }

  /// Step 27.
  func reportPosition(_ place: LatLon, accuracy: Double) async throws {
    try await tell(.report(Position(place: place, accuracy: accuracy, takenAt: now)))
  }

  /// Step 28.
  func setLastKnownPosition(_ place: LatLon, receivedAgoMs ago: Int64) async throws {
    guard !isRunning else { throw StepError("the last known position is stated before the launch") }
    try await tell(.lastKnown(Position(place: place, accuracy: Self.standardAccuracy, takenAt: now - ago)))
  }

  /// STEPS 6.4, step 27, in metres.
  static let standardAccuracy = 10.0

  // MARK: Stored data (33 to 37, 257, 258)

  /// Data for the app's storage, in the words of the step: what a tile holds is decided when it is
  /// written, because it is what the server would answer then.
  enum StoredData: Sendable {
    case seed(StorageSeed)
    /// Step 37. `header` replaces the answer's header of that name.
    case tile(TileOfKind, isNotPublished: Bool, header: NetworkRules.Header?, receivedAt: Instant)
    /// Step 257, with the window as it was at the step.
    case region(centre: LatLon, zoom: Double, WindowMetrics, StoredRegion, statedAt: Instant)
  }

  /// STEPS 3.3's `{region-state}`.
  enum StoredRegion: Sendable, Equatable {
    /// Milliseconds since the end of its download.
    case complete(agoMs: Int64)
    case incomplete(percent: Int)

    init(_ written: String) throws {
      if let m = written.wholeMatch(of: /complete, downloaded (.+) ago/) {
        self = .complete(agoMs: try StepValues.duration(String(m.1)))
      } else if let m = written.wholeMatch(of: /incomplete at (\d{1,2}) %/), let percent = Int(m.1) {
        self = .incomplete(percent: percent)
      } else {
        throw StepError("no state of a region: \(written)")
      }
    }

    /// How many tiles of a region are stored: for `incomplete`, the fewest with that progress, which
    /// REG-5 rounds down.
    func keptTiles(of all: Int) throws -> Int {
      guard case .incomplete(let percent) = self else { return all }
      let kept = (percent * all + 99) / 100
      guard all > 0, kept * 100 / all == percent else {
        throw StepError("a region of \(all) tiles has no progress of \(percent) %")
      }
      return kept
    }
  }

  private static let storedKey = "stored data"

  /// What the scenario has stated and nobody has written yet, in the steps' order.
  private(set) var storedData: [StoredData] {
    get { extras[Self.storedKey] as? [StoredData] ?? [] }
    set { extras[Self.storedKey] = newValue }
  }

  /// The bias of every answer that the scenario has put into the app's storage.
  private(set) var storedBiases: [LatLon] {
    get { extras["stored biases"] as? [LatLon] ?? [] }
    set { extras["stored biases"] = newValue }
  }

  /// Keeps data for the next launch, which writes them into the app's storage.
  func keep(_ data: StoredData) throws {
    guard !isRunning else { throw StepError("data are stored before a launch, not while the app runs") }
    switch data {
    case .seed(.answer(_, let lat, let lon, _, _)): storedBiases.append(LatLon(lat: lat, lon: lon))
    case .seed(.generated): storedBiases.append(LatLon(lat: 46.8, lon: 8.2))
    default: break
    }
    storedData.append(data)
  }

  /// Writes the stated data through the agent, in the app's own format; the app must not be launched.
  func writeStoredData() async throws {
    let all = storedData
    storedData = []
    for data in all {
      switch data {
      case .seed(let seed): try await device.side.storage(.seed(seed))
      case .tile(let tile, let isNotPublished, let header, let receivedAt):
        var answer = isNotPublished ? Self.notPublished : try storedAnswer(tile, regionTile: false)
        if let header {
          answer.headers = answer.headers.filter { $0.key.lowercased() != header.name.lowercased() }
          answer.headers[header.name] = header.value
        }
        try await write(tile, answer, receivedAt: receivedAt)
      case .region(let centre, let zoom, let window, let region, let statedAt):
        try await writeRegion(centre: centre, zoom: zoom, window, region, statedAt: statedAt)
      }
    }
  }

  private func writeRegion(
    centre: LatLon, zoom: Double, _ window: WindowMetrics, _ region: StoredRegion, statedAt: Instant
  ) async throws {
    guard
      case .tileKeys(let tiles) = try await device.side.read(.regionTiles(centre: centre, zoom: zoom, window: window))
    else { throw StepError("the app gives no tiles of a region") }
    let kept = try region.keptTiles(of: tiles.count)
    var completedAt: Instant?
    if case .complete(let ago) = region { completedAt = statedAt - ago }
    for tile in tiles.prefix(kept) {
      try await write(tile, try storedAnswer(tile, regionTile: true), receivedAt: completedAt ?? statedAt)
    }
    try await device.side.storage(
      .seed(.region(centre: centre, zoom: zoom, window: window, keptTiles: kept, completedAt: completedAt)))
  }

  private typealias StoredAnswer = (status: Int, headers: [String: String], body: Data)
  private static let notPublished: StoredAnswer = (404, ["Access-Control-Allow-Origin": "*"], Data())

  private func write(_ tile: TileOfKind, _ answer: StoredAnswer, receivedAt: Instant) async throws {
    try await device.side.storage(
      .seed(
        .tile(
          tile.kind, tile.key, status: answer.status, headers: answer.headers, body: Blob(answer.body),
          receivedAt: receivedAt)))
  }

  /// What the server would answer for a tile now (step 37). Where a rule makes it fail now, the tile
  /// was stored while the server still gave the plain answer of STEPS 4.1: a failure is never stored.
  /// `regionTile`: a stated 404 is stored too, as REG-4 counts it; step 37 has words of its own for one.
  private func storedAnswer(_ tile: TileOfKind, regionTile: Bool) throws -> StoredAnswer {
    if let answer = try serverAnswer(tile.kind, tile.key),
      answer.status == 200 || regionTile && answer.status == 404
    {
      return answer
    }
    let server: Server = tile.kind == .map ? .maps : .elevation
    let request = LoggedRequest(
      index: -1, launch: 0, url: "", headers: [:], sentAt: now, server: server, subject: .tile(tile.kind, tile.key))
    guard case .answer(let status, let headers, let body) = try servers.defaultAnswer(request).outcome,
      status == 200 || status == 404
    else { throw StepError("the terrain has a gap at the \(tile.kind) tile \(tile.key): nothing can be stored") }
    return (status, headers, body)
  }

  // MARK: The storage's life (42, 43)

  /// Step 42: a fresh install. On iOS the user removes the app and installs it again (G5), and with it
  /// goes the location access.
  func clearData() async throws {
    guard !isRunning else { throw StepError("the app's data are cleared while the app is closed") }
    try await device.system.clearData()
    choosesOpacity(nil)
    storedData = []
    seeds = []
    systemHoldsState = false
    state.apply(.access(.notDetermined, forThisSessionOnly: false))
  }

  /// Step 43. What the scenario has stored lies in the app's storage before the purge.
  func clearCache() async throws {
    if !isRunning, await device.process.isRunning { try await writeStoredData() }
    try await device.system.clearCache()
  }

  // MARK: Readings (179, 180)

  /// Whether the app has saved an answer to a text at any bias at which it can have one: those of the
  /// answers that the scenario stored and those of the app's own requests for that text.
  func hasSavedAnswer(to text: String) async throws -> Bool {
    let asked = log.requests(.one(.search(text))).compactMap { r -> LatLon? in
      let query = Dictionary(r.query.map { ($0.name, $0.value) }, uniquingKeysWith: { first, _ in first })
      guard let lat = query["lat"].flatMap(Double.init), let lon = query["lon"].flatMap(Double.init) else { return nil }
      return LatLon(lat: lat, lon: lon)
    }
    for bias in Set(storedBiases + asked) {
      let query = SideQuery.other(name: "saved-answer", values: [text, "\(bias.lat)", "\(bias.lon)"])
      guard case .bool(let isSaved) = try await device.side.read(query) else {
        throw StepError("the agent does not say whether the answer is saved")
      }
      if isSaved { return true }
    }
    return false
  }
}

extension LocationAccessState {
  /// The access as the app under test reads it.
  var seam: LocationCommand {
    switch self {
    case .notDecided: .access(.notDetermined)
    case .precise: .access(.whenInUse(precise: true))
    case .approximate: .access(.whenInUse(precise: false))
    case .preciseForThisSessionOnly: .access(.whenInUse(precise: true), forThisSessionOnly: true)
    case .refusedForGood: .access(.denied)
    }
  }
}

extension LocationDialogAnswer {
  /// The access that the answer gives.
  var access: LocationAccessState {
    switch self {
    case .precise: .precise
    case .approximate: .approximate
    case .once: .preciseForThisSessionOnly
    case .refuses: .refusedForGood
    }
  }
}
