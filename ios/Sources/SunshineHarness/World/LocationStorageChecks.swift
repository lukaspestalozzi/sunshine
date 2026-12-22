import SunshineAgent
import SunshineCore

/// What the checks of STEPS 6.4 and 6.14 hold a reading against, apart from the device that gives it.
/// Each throws with what it found. Trust-critical (QA-8).
enum LocationStorageChecks {
  // MARK: Location

  /// Step 31 for the location: `text` is the purpose text, where the step writes one.
  static func locationDialog(_ dialog: LocationDialog?, isShown: Bool, text: String?) throws {
    guard let dialog else {
      if isShown { throw StepError("the location permission dialog is not shown") }
      return
    }
    guard let text else {
      if !isShown { throw StepError("the location permission dialog is shown") }
      return
    }
    let isSame = Array(dialog.text.unicodeScalars) == Array(text.unicodeScalars)
    if isSame != isShown { throw StepError("the location permission dialog has the text `\(dialog.text)`") }
  }

  /// Step 256.
  static func offersBothAccuracies(_ dialog: LocationDialog?) throws {
    guard let dialog else { throw StepError("the location permission dialog is not shown") }
    guard dialog.offersPreciseAndApproximate else { throw StepError("the dialog offers no choice of the accuracy") }
  }

  /// Step 204: on iOS the key without which the system ignores a request for `Always`.
  static func backgroundLocation(_ app: InstalledApp, isAsked: Bool) throws {
    let keys = app.declaredKeys.filter { $0.hasPrefix("NSLocationAlways") }
    guard keys.isEmpty == isAsked else { return }
    throw StepError(keys.isEmpty ? "the app declares no use of the location in the background" : "it declares \(keys)")
  }

  /// Step 205.
  static func highestAccuracy(_ reading: LocationReading) throws {
    guard reading.isReceiving else { throw StepError("the app has no running request for positions") }
    guard reading.wantsBestAccuracy else { throw StepError("the request asks for a lower accuracy") }
  }

  /// Steps 206 and 248: `instants` of what happened, counted in the range with both its ends.
  static func count(
    _ instants: [Instant], _ bound: CountBound, in range: ClosedRange<Instant>?, describe: (Instant) -> String
  ) throws {
    let counted = instants.filter { range?.contains($0) ?? true }
    guard !bound.holds(counted.count) else { return }
    let all = instants.isEmpty ? "there was none" : "they were at \(instants.map(describe).joined(separator: ", "))"
    throw StepError("found \(counted.count), not \(bound): \(all)")
  }

  // MARK: Stored data

  /// Step 177. Without `as not published` the tile's file is meant: a stored 404 is none.
  static func tile(_ stored: StoredTileReading?, isStored: Bool, asNotPublished: Bool) throws {
    let holds = stored.map { $0.isNotPublished == asNotPublished } ?? false
    guard holds != isStored else { return }
    switch stored {
    case nil: throw StepError("it is not stored")
    case let tile? where tile.isNotPublished: throw StepError("it is stored as not published")
    case let tile?: throw StepError("it is stored, with \(tile.bytes) bytes")
    }
  }

  /// Step 178, whose tolerance has no default: without one the size is exact.
  static func size(bytes: Double, mib: Double, _ tolerance: StepTolerance?) throws {
    let allowed: Double
    switch tolerance?.unit {
    case nil: allowed = 0
    case "%": allowed = mib * (tolerance?.value ?? 0) / 100
    case "", "MiB": allowed = tolerance?.value ?? 0
    case let unit?: throw StepError("a size has no tolerance in \(unit)")
    }
    let found = bytes / 1_048_576
    guard abs(found - mib) <= allowed + 1e-9 else { throw StepError("they take \(found) MiB (\(Int(bytes)) bytes)") }
  }

  /// Step 179.
  static func places(_ titles: [String], _ bound: CountBound, titled title: String?) throws {
    let counted = titles.filter { found in title.map { Array($0.unicodeScalars) == Array(found.unicodeScalars) } ?? true
    }
    guard !bound.holds(counted.count) else { return }
    let some = titles.prefix(10).map { "`\($0)`" }.joined(separator: ", ")
    throw StepError("found \(counted.count), not \(bound): the app has saved \(titles.count) places \(some)")
  }

  // MARK: The installed app

  /// Step 182.
  static func noNotification(_ shown: [String], questions: [String] = []) throws {
    guard shown.isEmpty else { throw StepError("the app shows \(shown.map { "`\($0)`" }.joined(separator: ", "))") }
    guard questions.isEmpty else {
      throw StepError("the system asks \(questions.map { "`\($0)`" }.joined(separator: ", "))")
    }
  }

  /// Step 183. An application id is Android's word for what iOS calls the bundle identifier.
  static func identity(_ app: InstalledApp, _ identity: String, is text: String) throws {
    let found: String
    switch identity {
    case "bundle identifier": found = app.bundleIdentifier
    case "name": found = app.name
    default: throw StepError("an iOS app has no \(identity)")
    }
    guard Array(found.unicodeScalars) == Array(text.unicodeScalars) else { throw StepError("it is `\(found)`") }
  }

  /// Step 263: `iOS 26` is the lowest system 26.0.
  static func lowestSystem(_ app: InstalledApp, is text: String) throws {
    var parts = app.lowestSystem.split(separator: ".")
    while parts.count > 1, parts.last?.allSatisfy({ $0 == "0" }) == true { parts.removeLast() }
    let found = "iOS \(parts.joined(separator: "."))"
    guard found == text else { throw StepError("it runs on \(found) and newer") }
  }
}
