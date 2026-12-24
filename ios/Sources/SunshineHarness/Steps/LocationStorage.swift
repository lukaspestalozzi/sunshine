import Foundation
import SunshineAgent
import SunshineCore

/// The steps of STEPS 6.4 (location: 25 to 32, 203 to 206, 256), 6.5 (storage: 33 to 43, 257, 258)
/// and 6.14 (stored data and the installed app: 177 to 183, 248, 259, 260, 263). Package 08.
extension Registry {
  mutating func locationStorage() {
    location()
    locationChecks()
    storedBeforeLaunch()
    storageConditions()
    storedDataChecks()
    installedAppChecks()
  }

  // MARK: Location (6.4)

  private mutating func location() {
    define(25) { world, _, args in
      try await world.tell(.services(on: args.word(0) == "on") as LocationCommand)
    }
    define(26, "access") { world, _, args in
      let written = try args.raw(0)
      guard let access = LocationAccessState(rawValue: written) else { throw StepError("no access of iOS: \(written)") }
      try await world.setLocationAccess(access)
    }
    define(27, "position", "accuracy") { world, _, args in
      let accuracy = args.has(1) ? try args.accuracy(1) : World.standardAccuracy
      try await world.reportPosition(try args.position(0), accuracy: accuracy)
    }
    define(28, "position", "duration") { world, _, args in
      try await world.setLastKnownPosition(try args.position(0), receivedAgoMs: try args.milliseconds(1))
    }
    define(29, "answer") { world, _, args in
      let written = try args.raw(0)
      guard let answer = LocationDialogAnswer(rawValue: written) else {
        throw StepError("the dialog of iOS has no answer that \(written)")
      }
      try await world.answerLocationDialog(answer)
    }
    define(203, "angle") { world, _, args in
      try await world.tell(.heading(try args.angle(0)) as LocationCommand)
    }
  }

  private mutating func locationChecks() {
    define(31, "text") { _, device, args in
      let isShown = !args.hasPart(0)
      guard args.word(0) == "location" else {
        // The app never asks for notifications: every alert but the location's would be that question.
        guard !args.has(0) else { throw StepError("iOS's question for notifications has no text of the app") }
        let others = try await device.system.otherAlerts()
        if isShown == others.isEmpty {
          let seen = others.isEmpty ? "not shown" : "shown: \(others.joined(separator: ", "))"
          throw StepError("the notification permission dialog is \(seen)")
        }
        return
      }
      let text = args.has(0) ? try args.text(0) : nil
      let dialog =
        text == nil ? try await device.system.locationDialog() : try await device.system.locationDialogWithText()
      try LocationStorageChecks.locationDialog(dialog, isShown: isShown, text: text)
    }
    define(32) { world, _, args in
      let isReceiving = try await world.locationReading().isReceiving
      if isReceiving == args.hasPart(0) {
        throw StepError("the app is \(isReceiving ? "" : "not ")receiving positions")
      }
    }
    define(204) { _, device, args in
      try LocationStorageChecks.backgroundLocation(
        try await device.system.installedApp(), isAsked: !args.hasPart(0))
    }
    define(205) { world, _, _ in try LocationStorageChecks.highestAccuracy(try await world.locationReading()) }
    define(206, "count", "instant", "instant") { world, _, args in
      let taken = try await world.records().positions.map(\.at)
      try LocationStorageChecks.count(
        taken, try args.count(0), in: try world.range(args, from: 1), describe: world.seconds)
    }
    define(256) { _, device, _ in
      try LocationStorageChecks.offersBothAccuracies(try await device.system.locationDialog())
    }
  }

  // MARK: Storage (6.5)

  private mutating func storedBeforeLaunch() {
    define(33) { world, _, args in
      guard args.table.first == ["setting", "value"], args.table.count > 1 else {
        throw StepError("the settings are a table with the columns setting and value")
      }
      for row in args.table.dropFirst() {
        try world.keep(.seed(.setting(name: row[0], value: row[0] == "Last view" ? Self.lastView(row[1]) : row[1])))
        if row[0] == World.opacitySetting { world.choosesOpacity(row[1]) }
      }
    }
    define(34) { world, _, _ in
      try world.keep(.seed(.unreadableSettings))
      world.choosesOpacity(nil)
    }
    define(35) { world, _, _ in try world.keep(.seed(.setting(name: "First-run hint", value: "dismissed"))) }
    define(36, "text", "n", "n", "duration") { world, _, args in
      let places = Blob(try SearchPlaces.geoJSON(args.table))
      let receivedAt = world.now - (try args.milliseconds(3))
      try world.keep(
        .seed(
          .answer(
            text: try args.text(0), lat: try args.number(1), lon: try args.number(2), body: places,
            receivedAt: receivedAt)))
    }
    define(37, "key", "duration", "text") { world, _, args in
      let tile = TileOfKind(kind: args.word(0) == "map" ? .map : .elevation, key: try args.key(0))
      let header = args.has(2) ? try NetworkRules.Header(try args.text(2)) : nil
      try world.keep(
        .tile(
          tile, isNotPublished: args.hasPart(0), header: header, receivedAt: world.now - (try args.milliseconds(1))))
    }
    define(257, "position", "zoom", "region-state") { world, _, args in
      try world.keep(
        .region(
          centre: try args.position(0), zoom: try args.number(1), world.window, try World.StoredRegion(try args.raw(2)),
          statedAt: world.now))
    }
    define(258, "n", "n", "duration") { world, _, args in
      let newestAt = world.now - (try args.milliseconds(2))
      try world.keep(.seed(.generated(places: try args.whole(0), answers: try args.whole(1), newestAt: newestAt)))
    }
  }

  private mutating func storageConditions() {
    define(38) { world, _, args in
      guard let condition = StorageCommand.Condition(rawValue: args.word(0)) else {
        throw StepError("no condition of the storage: \(args.word(0))")
      }
      try await world.tell(.condition(condition) as StorageCommand)
    }
    define(39, "n") { world, _, args in
      try await world.tell(.freeBytes(Int64((try args.number(0) * 1_048_576).rounded())) as StorageCommand)
    }
    define(41, "stored") { world, _, args in
      let isPlaces = try args.raw(0) == "the saved places"
      try await world.tell(.failRemoval(isPlaces ? .savedPlaces : .browsedTiles) as StorageCommand)
    }
    define(42) { world, _, _ in try await world.clearData() }
    define(43) { world, _, _ in try await world.clearCache() }
  }

  // MARK: Stored data (6.14)

  private mutating func storedDataChecks() {
    define(177, "key") { world, _, args in
      let kind: TileKind = args.word(0) == "map" ? .map : .elevation
      guard case .storedTile(let tile) = try await world.storedData().read(.storedTile(kind, try args.key(0))) else {
        throw StepError("the agent gives no stored tile")
      }
      try LocationStorageChecks.tile(tile, isStored: !args.hasPart(0), asNotPublished: args.hasPart(1))
    }
    define(178, "n", "tolerance") { world, _, args in
      let kind: TileKind = args.word(0) == "map" ? .map : .elevation
      guard case .number(let bytes) = try await world.storedData().read(.storedBytes(kind)) else {
        throw StepError("the agent gives no size")
      }
      try LocationStorageChecks.size(
        bytes: bytes, mib: try args.number(0), args.has(1) ? try args.tolerance(1) : nil)
    }
    define(179, "count", "text") { world, _, args in
      guard case .texts(let titles) = try await world.storedData().read(.savedPlaces) else {
        throw StepError("the agent gives no saved places")
      }
      try LocationStorageChecks.places(titles, try args.count(0), titled: args.has(1) ? try args.text(1) : nil)
    }
    define(180, "text") { world, _, args in
      let isSaved = try await world.hasSavedAnswer(to: try args.text(0))
      if isSaved == args.hasPart(0) { throw StepError("an answer is \(isSaved ? "" : "not ")saved") }
    }
    define(248, "count", "instant", "instant") { world, _, args in
      let kind: TileKind = args.word(0) == "map" ? .map : .elevation
      let reads = try await world.records().tileReads.filter { $0.tile.kind == kind }.map(\.at)
      try LocationStorageChecks.count(
        reads, try args.count(0), in: try world.range(args, from: 1), describe: world.seconds)
    }
    define(260, "n", "text") { world, _, args in
      let (n, expected) = (try args.whole(0), try args.text(1))
      let found = try await world.regionStatus(n)
      guard Array(found.unicodeScalars) == Array(expected.unicodeScalars) else { throw StepError("found `\(found)`") }
    }
  }

  // MARK: The installed app (6.14)

  private mutating func installedAppChecks() {
    define(182) { _, device, _ in
      // Without the right to notify iOS shows no banner: an app that begins to notify asks for it first.
      try LocationStorageChecks.noNotification(
        try await device.system.notifications(), questions: try await device.system.otherAlerts())
    }
    define(183, "identity", "text") { _, device, args in
      try LocationStorageChecks.identity(
        try await device.system.installedApp(), try args.raw(0), is: try args.text(1))
    }
    define(259, "kept") { _, device, args in
      let written = try args.raw(0)
      guard let data = KeptData(rawValue: written) else { throw StepError("no kept data: \(written)") }
      let isPart = try await device.system.backupHolds(data)
      if isPart == args.hasPart(0) { throw StepError("the backup holds \(isPart ? "a file" : "no file") with them") }
    }
    define(263, "text") { _, device, args in
      try LocationStorageChecks.lowestSystem(try await device.system.installedApp(), is: try args.text(0))
    }
  }

  /// `Lauterbrunnen at map zoom 13` with the place's coordinates, which the app stores (step 33). A
  /// value that is not allowed stays as it is written.
  static func lastView(_ written: String) -> String {
    let parts = written.components(separatedBy: " at map zoom ")
    guard parts.count == 2, let place = StepValues.places[parts[0]] else { return written }
    let (lat, lon) = (place.lat < 0 ? "S" : "N", place.lon < 0 ? "W" : "E")
    return "\(abs(place.lat))° \(lat), \(abs(place.lon))° \(lon) at map zoom \(parts[1])"
  }
}

extension World {
  func locationReading() async throws -> LocationReading {
    // A process that has ended has no request.
    guard isRunning else { return LocationReading() }
    guard case .location(let reading) = try await device.side.read(.location) else {
      throw StepError("the agent gives no reading of the location")
    }
    return reading
  }

  /// The range of the parameters `between {instant} and {instant}`; nil where they are not written.
  func range(_ args: Arguments, from i: Int) throws -> ClosedRange<Instant>? {
    guard args.has(i) else { return nil }
    guard let from = try instant(try args.instant(i)), let to = try instant(try args.instant(i + 1)) else {
      throw StepError("the request that an instant names was not sent")
    }
    guard from <= to else { throw StepError("the range ends before it begins") }
    return from...to
  }

  /// Step 260: the status as the list shows it, and while the list is not on the screen as the app
  /// would show it.
  func regionStatus(_ n: Int) async throws -> String {
    let snapshot = try await Snapshot(of: self)
    if let i = try snapshot.find(.id("region-\(n)-status")) { return snapshot.visibleText(i) }
    guard case .regions(let regions) = try await device.side.read(.regions) else {
      throw StepError("the agent gives no regions")
    }
    guard regions.indices.contains(n - 1) else { throw StepError("the list has \(regions.count) regions") }
    return regions[n - 1].status
  }
}
