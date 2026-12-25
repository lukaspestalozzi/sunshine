import Foundation
import SunshineAgent
import SunshinePlatform

/// The device around the app, by `simctl`, Hands and the harness app's own readings (design D6.6).
/// What a scenario changes of the device is noted, and `prepare` takes it back for the next one.
struct SimulatorSystem: DeviceSystem {
  /// What differs from STEPS 4.1.
  struct Changes: Sendable, Equatable {
    var textSize = false
    var dark = false
    var reduceMotion = false
    /// `simctl privacy`, or an answer to the system's question.
    var location = false
    var isUpdated = false
    var language: [String] = []
    var twelveHours = false
    var orientation = Orientation.portrait
    /// A window that does not fill the iPad's screen: the user's by its corner, or the seam's.
    var windowIsSmall = false
    var windowIsSeam = false
  }
  let settings: SimulatorSettings
  let simctl: Simctl
  let hands: HandsClient
  let side: SimulatorSide
  let process: SimulatorProcess
  let screen: SimulatorScreen
  /// How long the scene and the settings may take to follow: on a Mac that had just started iOS told the app
  /// 36 s late that it was in the background (round 12).
  var seconds = 60.0
  /// How long the system may take to write the user defaults.
  var settingsSeconds = 60.0
  let changes = Guarded(Changes())

  // MARK: Between two scenarios

  func prepare(window: WindowMetrics) async throws {
    let own = [settings.width, settings.height].sorted()
    // STEPS 4.1's 400 × 850 stands for the iPhone of the untagged scenarios (design D7.3).
    let isDefault = window == .standard && own == [402, 874]
    guard [window.width, window.height].sorted() == own || isDefault else {
      throw SideError(
        .notOnThisDevice, "\(settings.type) has no window of \(Int(window.width)) x \(Int(window.height))")
    }
    try await process.beginScenario()
    try await takeBack()
    if await process.isRunning, try await !appIsInFront() { try await returnToApp() }
    let orientation: Orientation = window.width > window.height ? .landscape : .portrait
    // Only the app's scene says when the screen has turned.
    if orientation != changes.with({ $0.orientation }) { try await process.start() }
    try await turn(to: orientation)
  }

  func putBack() async throws { try await prepare(window: .device(width: settings.width, height: settings.height)) }

  /// Each change is struck off once it is undone, so that one that fails is tried again.
  private func takeBack() async throws {
    if await process.isRunning, try await side.device().asksForLocation {
      changes.with { $0.location = true }
      try await touchAlert(button: "Don")
    }
    if changes.with({ !$0.language.isEmpty || $0.twelveHours }) {
      try await process.setDeviceArguments(Self.startArguments())
      changes.with {
        $0.language = []
        $0.twelveHours = false
      }
    }
    if changes.with({ $0.isUpdated }) {
      try await process.end(.discarded)
      try await simctl.run("install", [settings.app], seconds: 300)
      changes.with { $0.isUpdated = false }
    }
    if changes.with({ $0.location }) {
      // iOS 27 told a process nothing of it once the user had allowed access for one session, not even a new
      // location manager (round 11); the next process asks the system anew.
      if try await !resetLocationAccess(within: min(3, seconds)) { try await process.end(.discarded) }
      changes.with { $0.location = false }
    }
    if changes.with({ $0.textSize }) {
      _ = try await setTextSize(percent: 100)
      changes.with { $0.textSize = false }
    }
    if changes.with({ $0.dark }) { try await set(.darkMode, on: false) }
    if changes.with({ $0.reduceMotion }) { try await set(.reduceMotion, on: false) }
    if changes.with({ $0.windowIsSmall || $0.windowIsSeam }) {
      try await process.start()
      try await fillScreen()
    }
  }

  /// Asks until the answer is yes; `otherwise` says what did not happen.
  private func wait(_ otherwise: String, until holds: () async throws -> Bool) async throws {
    let end = Date(timeIntervalSinceNow: seconds)
    while try await !holds() {
      guard end.timeIntervalSinceNow > 0 else { throw SideError(.broken, "\(otherwise) within \(Int(seconds)) s") }
      try await Task.sleep(for: .milliseconds(100))
    }
  }

  /// Waits until the running app has a setting; one that starts later reads it then.
  private func waitForApp(_ what: String, _ holds: @escaping (DeviceReading) -> Bool) async throws {
    guard await process.isRunning else { return }
    try await wait("the app did not hear of \(what)") { holds(try await side.device()) }
  }

  // MARK: The window (44, 45, 210, 251)

  func displayScale() async throws -> Double { try await screen.window().scale }

  func rotate(to o: Orientation) async throws { try await turn(to: o) }

  private func turn(to o: Orientation) async throws {
    guard changes.with({ $0.orientation }) != o else { return }
    if changes.with({ $0.windowIsSeam }) { try await fillScreen() }
    var command = HandsCommand("rotate")
    command.to = o.rawValue
    try await hands.send(command)
    changes.with { $0.orientation = o }
    try await waitForApp("the turn to \(o.rawValue)") { ($0.screen.width > $0.screen.height) == (o == .landscape) }
    try await readOrigin()
  }

  func setWindow(width: Double, height: Double, aboutThatSize: Bool) async throws {
    let now = try await side.device()
    let isDefault = width == 400 && height == 850 && settings.width == 402 && settings.height == 874
    if !aboutThatSize || Self.isNear(now.screen, width, height) {
      if isDefault || Self.isNear(now.screen, width, height, within: 0) || aboutThatSize {
        return try await fillScreen()
      }
      let turned = ScreenRect(x: 0, y: 0, width: now.screen.height, height: now.screen.width)
      guard Self.isNear(turned, width, height, within: 0) else {
        throw SideError(.notOnThisDevice, "\(settings.type) has no window of \(Int(width)) x \(Int(height))")
      }
      try await fillScreen()
      return try await turn(to: width > height ? .landscape : .portrait)
    }
    guard settings.isPad else { throw SideError(.notOnThisDevice, "only the iPad has windows of other sizes") }
    guard width <= now.screen.width, height <= now.screen.height * 1.1 else {
      throw SideError(.refused, "\(Int(width)) x \(Int(height)) is larger than the screen as it is turned now")
    }
    // Spike S5: in landscape the iPad gave no window narrower than 767 pt to the drag of its corner.
    if now.screen.width > now.screen.height {
      if changes.with({ $0.windowIsSmall }) { try await fillScreen() }
      try await giveSize(width, height)
    } else {
      if changes.with({ $0.windowIsSeam }) { try await fillScreen() }
      changes.with { $0.windowIsSmall = true }
      try await dragCorner(to: width, height)
    }
  }

  static func isNear(_ r: ScreenRect, _ width: Double, _ height: Double, within share: Double = 0.1) -> Bool {
    abs(r.width - width) <= width * share && abs(r.height - height) <= height * share
  }

  private func fillScreen() async throws {
    if changes.with({ $0.windowIsSeam }) {
      _ = try await side.harness("harness-size")
      changes.with { $0.windowIsSeam = false }
    }
    if changes.with({ $0.windowIsSmall }) {
      let size = try await side.device().screen
      try await dragCorner(to: size.width, size.height)
      changes.with { $0.windowIsSmall = false }
    }
    try await readOrigin()
  }

  /// The app's window gets the size inside its scene, which stays as it is.
  private func giveSize(_ width: Double, _ height: Double) async throws {
    changes.with { $0.windowIsSeam = true }
    _ = try await side.harness("harness-size", [width, height])
    try await waitForApp("its window's size") { Self.isNear($0.window, width, height, within: 0.01) }
    try await readOrigin()
  }

  /// As the user does it: the window's corner is dragged until the size is within 10 %. A window that
  /// is to fill the screen must fill it: one a little smaller keeps its size when the device turns.
  private func dragCorner(to width: Double, _ height: Double) async throws {
    for _ in 0..<5 {
      let now = try await side.device()
      let fills = now.screen.width == width && now.screen.height == height
      if fills ? now.window == now.screen : Self.isNear(now.window, width, height) { return try await readOrigin() }
      var drag = HandsCommand("drag")
      drag.place = "board"
      // On the corner's handle: the corner is round, and 3 pt from its edges is beside the window.
      drag.x = now.window.maxX - 15
      drag.y = now.window.maxY - 15
      drag.toX = min(now.window.x + width, now.screen.width) - 15
      drag.toY = min(now.window.y + height, now.screen.height) - 15
      drag.press = 0.3
      drag.speed = 800
      drag.hold = 0.3
      try await hands.send(drag)
      // The window springs to a size of the system's.
      try await Task.sleep(for: .milliseconds(1200))
    }
    let last = try await side.device().window
    throw SideError(
      .broken, "the iPad gave a window of \(last.width) x \(last.height) in place of \(Int(width)) x \(Int(height))")
  }

  private func readOrigin() async throws {
    guard await process.isRunning else { return screen.origin.with { $0 = ScreenPoint(x: 0, y: 0) } }
    let window = try await side.device().window
    screen.origin.with { $0 = ScreenPoint(x: window.x, y: window.y) }
  }

  // MARK: The settings (46, 48, 49)

  /// The names of `simctl` and of UIKit, and the size of the body text in pt, which is 17 at 100 %
  /// (spike S5 measured them on iOS 27).
  static let textSizes: [(name: String, category: String, body: Double)] = [
    ("extra-small", "XS", 14), ("small", "S", 15), ("medium", "M", 16), ("large", "L", 17), ("extra-large", "XL", 19),
    ("extra-extra-large", "XXL", 21), ("extra-extra-extra-large", "XXXL", 23),
    ("accessibility-medium", "AccessibilityM", 28), ("accessibility-large", "AccessibilityL", 33),
    ("accessibility-extra-large", "AccessibilityXL", 40), ("accessibility-extra-extra-large", "AccessibilityXXL", 47),
    ("accessibility-extra-extra-extra-large", "AccessibilityXXXL", 53),
  ]

  func setTextSize(percent: Double) async throws -> Double {
    let wanted = percent / 100 * 17
    let size = Self.textSizes.min { abs($0.body - wanted) < abs($1.body - wanted) } ?? Self.textSizes[3]
    changes.with { $0.textSize = true }
    try await simctl.run("ui", ["content_size", size.name])
    try await waitForApp("the text size \(size.name)") { $0.textSize == size.category }
    return size.body / 17 * 100
  }

  func set(_ setting: DeviceSetting, on: Bool) async throws {
    switch setting {
    case .darkMode:
      changes.with { $0.dark = on }
      let name = on ? "dark" : "light"
      try await simctl.run("ui", ["appearance", name])
      // The app declares the light appearance alone, so its own traits stay light: the device says it.
      try await wait("the device did not take the \(name) appearance") { try await isDark() == on }
    case .reduceMotion:
      changes.with { $0.reduceMotion = on }
      try await simctl.run(
        "spawn", ["defaults", "write", "com.apple.Accessibility", "ReduceMotionEnabled", "-bool", "\(on)"])
      try await simctl.run("spawn", ["notifyutil", "-p", "com.apple.accessibility.cache.reduce.motion"])
      try await waitForApp("reduce motion") { $0.reduceMotion == on }
      if await process.isRunning { try await side.system(.reduceMotion(on)) }
    case .screenReader:
      // VoiceOver cannot be switched on in the simulator (D6.6).
      if await process.isRunning { try await side.system(.screenReader(on)) }
    case .twelveHourClock:
      try await setAtStart("the form of the clock") { $0.twelveHours = on }
    }
  }

  func isDark() async throws -> Bool {
    String(decoding: try await simctl.run("ui", ["appearance"]), as: UTF8.self).contains("dark")
  }

  func setLanguage(_ name: String) async throws {
    let arguments = try Self.languageArguments(name)
    try await setAtStart("the language") { $0.language = arguments }
  }

  /// What the system reads at the process's start: the process of the last scenario ends, and the
  /// launch of this one starts another.
  private func setAtStart(_ what: String, _ change: @Sendable (inout Changes) -> Void) async throws {
    if await process.isRunning, try await side.device().hasApp {
      throw SideError(.notOnThisDevice, "\(what) is read at the process's start: it is stated before the launch")
    }
    let now = changes.with {
      change(&$0)
      return $0
    }
    try await process.setDeviceArguments(Self.startArguments(language: now.language, twelveHours: now.twelveHours))
  }

  /// The clock's form is always stated: the simulator's own is that of its region, 12 hours in the
  /// United States, and a scenario begins with 24 (STEPS 4.1).
  static func startArguments(language: [String] = [], twelveHours: Bool = false) -> [String] {
    language + [twelveHours ? "-AppleICUForce12HourTime" : "-AppleICUForce24HourTime", "<true/>"]
  }

  /// `German (Switzerland)` as the language `de-CH` and the region's formats `de_CH`.
  static func languageArguments(_ name: String) throws -> [String] {
    let english = Locale(identifier: "en_US")
    guard let parts = name.wholeMatch(of: /([^(]+?)(?: \((.+)\))?/) else {
      throw SideError(.refused, "\(name) is no language")
    }
    let languages = Locale.LanguageCode.isoLanguageCodes.map(\.identifier).filter { $0.count == 2 }
    guard let language = languages.first(where: { english.localizedString(forLanguageCode: $0) == String(parts.1) })
    else { throw SideError(.refused, "no language is named \(parts.1)") }
    guard let regionName = parts.2 else { return ["-AppleLanguages", "(\(language))", "-AppleLocale", language] }
    let regions = Locale.Region.isoRegions.map(\.identifier)
    guard let region = regions.first(where: { english.localizedString(forRegionCode: $0) == String(regionName) })
    else { throw SideError(.refused, "no region is named \(regionName)") }
    return ["-AppleLanguages", "(\(language)-\(region))", "-AppleLocale", "\(language)_\(region)"]
  }

  // MARK: The location (26, 29, 31, 118, 256)

  /// What the system itself holds. Approximate access is the seam's: the simulator's question has no
  /// switch for it, and the Settings app takes longer than a step may (spike S3).
  func setLocationAccess(_ access: LocationAccessState) async throws {
    changes.with { $0.location = true }
    switch access {
    case .notDecided:
      guard try await resetLocationAccess(within: seconds) else {
        throw SideError(.broken, "the app's access to the location was not reset within \(Int(seconds)) s")
      }
    case .precise, .approximate, .preciseForThisSessionOnly:
      try await simctl.run("privacy", ["grant", "location", settings.bundle])
    case .refusedForGood: try await simctl.run("privacy", ["revoke", "location", settings.bundle])
    }
  }

  /// Until the app itself finds it undecided: only then does the system ask again. After an answer to its
  /// question the system did not always tell the running app of the reset (round 10). Whether the app has
  /// found it so in time.
  private func resetLocationAccess(within seconds: Double) async throws -> Bool {
    let end = Date(timeIntervalSinceNow: seconds)
    repeat {
      try await simctl.run("privacy", ["reset", "location", settings.bundle])
      guard await process.isRunning else { return true }
      if try await side.harnessBool("harness-location") { return true }
      try await Task.sleep(for: .milliseconds(100))
    } while end.timeIntervalSinceNow > 0
    return false
  }

  func locationDialog() async throws -> LocationDialog? {
    guard await process.isRunning, try await side.device().asksForLocation else { return nil }
    changes.with { $0.location = true }
    let alert = try await screen.alert(seconds: 10)
    guard let title = alert.first else { throw SideError(.broken, "the app asked, and the system shows no question") }
    let texts = alert.filter { $0.type == "text" && $0.label != title.label && !$0.label.isEmpty }.map(\.label)
    let hasSwitch = alert.contains { "\($0.label) \($0.identifier)".localizedCaseInsensitiveContains("precise") }
    let offers = if hasSwitch { true } else { try await asksForPreciseLocation() }
    return LocationDialog(text: texts.first ?? "", offersPreciseAndApproximate: offers)
  }

  /// The simulator's question shows neither the map nor its switch (spike S3, both runners). There the
  /// app's own part counts: the system offers the choice unless the app declares that it wants the
  /// reduced accuracy alone.
  private func asksForPreciseLocation() async throws -> Bool {
    try await !installedApp().declaredKeys.contains("NSLocationDefaultAccuracyReduced")
  }

  func answerLocationDialog(_ answer: LocationDialogAnswer) async throws {
    guard await process.isRunning, try await side.device().asksForLocation else {
      throw SideError(.refused, "the location permission dialog is not open")
    }
    changes.with { $0.location = true }
    switch answer {
    case .precise, .approximate: try await touchAlert(button: "While Using")
    case .once: try await touchAlert(button: "Allow Once")
    case .refuses: try await touchAlert(button: "Don")
    }
  }

  /// By a part of the button's label: its apostrophe is a typographer's.
  private func touchAlert(button: String) async throws {
    var command = HandsCommand("touch")
    command.place = "board"
    command.type = "button"
    command.has = button
    command.seconds = 10
    guard try await hands.send(command).exists == true else {
      throw SideError(.broken, "the location question has no button \(button)")
    }
    try await wait("the location question did not close") { try await !side.device().asksForLocation }
    try await wait("the app did not come back from the question") { try await appIsInFront() }
  }

  // MARK: Leaving and coming back (55 to 57, 162)

  func leaveApp() async throws {
    await process.leavesFront()
    try await hands.send(HandsCommand("home"))
    try await wait("the app did not leave the front with its state kept") {
      try await side.harnessBool("harness-background")
    }
  }

  func returnToApp() async throws {
    guard await process.isRunning else { return try await process.start() }
    try await hands.send(HandsCommand("activate"))
    try await wait("the app did not come back to the front") { try await appIsInFront() }
    await process.cameToFront()
  }

  func appIsInFront() async throws -> Bool {
    guard await process.isRunning else { return false }
    return try await side.harnessBool("harness-front")
  }

  // MARK: The installed app (42, 43, 60, 209)

  func clearData() async throws {
    try await process.end(.discarded)
    try await simctl.run("uninstall", [settings.bundle], seconds: 120)
    try await simctl.run("install", [settings.app], seconds: 300)
    // The system has forgotten the access with the app.
    changes.with {
      $0.location = false
      $0.isUpdated = false
    }
  }

  /// What the system's purge does: it empties the folders that it may, from outside the app.
  func clearCache() async throws {
    let container = try await folder("data")
    guard container.contains("/Containers/Data/Application/") else {
      throw SideError(.broken, "no container of an app: \(container)")
    }
    for name in ["Library/Caches", "tmp"] {
      let folder = URL(fileURLWithPath: container).appending(path: name)
      for item in (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? [] {
        try FileManager.default.removeItem(at: item)
      }
    }
  }

  /// The same build with the next number, over the one that is installed.
  func installUpdate() async throws {
    try await process.end(.discarded)
    try await settingsReachTheDisk()
    let temporary = FileManager.default.temporaryDirectory.appending(path: "sunshine-update-\(UUID().uuidString)")
    try FileManager.default.createDirectory(at: temporary, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: temporary) }
    let app = temporary.appending(path: URL(fileURLWithPath: settings.app).lastPathComponent)
    try FileManager.default.copyItem(at: URL(fileURLWithPath: settings.app), to: app)
    let before = Int(try await infoValue("CFBundleVersion")) ?? 100
    let plist = app.appending(path: "Info.plist").path
    _ = try await simctl.program(["/usr/bin/plutil", "-replace", "CFBundleVersion", "-string", "\(before + 1)", plist])
    changes.with { $0.isUpdated = true }
    try await simctl.run("install", [app.path], seconds: 300)
    let after = try await infoValue("CFBundleVersion")
    guard after == "\(before + 1)" else { throw SideError(.broken, "the installed build is \(after) after the update") }
  }

  /// `simctl install` gives the app's data another folder. A process of the system, not the app, writes the
  /// user defaults, and later than the app sets them: what it had not written by then was gone, while every
  /// file of the app's own was there (round 9). A user's update comes long after.
  private func settingsReachTheDisk() async throws {
    guard let said = await process.settingsAtEnd else { return }
    let file = "\(try await folder("data"))/Library/Preferences/\(settings.bundle).plist"
    let end = Date(timeIntervalSinceNow: settingsSeconds)
    while true {
      let missing = try Self.unwritten(said, in: FileManager.default.contents(atPath: file))
      if missing.isEmpty { return }
      guard end.timeIntervalSinceNow > 0 else {
        throw SideError(
          .broken, "iOS has not written the settings in \(Int(settingsSeconds)) s: \(missing.joined(separator: ", "))")
      }
      try await Task.sleep(for: .milliseconds(100))
    }
  }

  /// The settings that are not in the file as the system said, by their keys; both are property lists.
  static func unwritten(_ said: Data, in file: Data?) throws -> [String] {
    func values(_ data: Data) throws -> [String: Data] {
      let list = try PropertyListSerialization.propertyList(from: data, format: nil) as? [String: Any] ?? [:]
      return try list.mapValues {
        try PropertyListSerialization.data(fromPropertyList: ["value": $0], format: .xml, options: 0)
      }
    }
    let (said, written) = (try values(said), try file.map(values) ?? [:])
    return Set(said.keys).union(written.keys).filter { said[$0] != written[$0] }.sorted()
  }

  /// `simctl shutdown` ends the system's processes at once, an iPhone in order: the settings are written first.
  func restart() async throws {
    try await settingsReachTheDisk()
    try await process.restartDevice()
  }

  // MARK: What the system shows of the app (119, 182, 183, 204, 259, 263)

  func keyboardIsShown() async throws -> Bool {
    try await screen.snapshot().contains { $0.role == "keyboard" && $0.isShown }
  }

  /// They are SpringBoard's, whatever the app says of itself. The location's has a button of its own words.
  func otherAlerts() async throws -> [String] {
    let alert = try await screen.alert(seconds: 0)
    guard let title = alert.first, !alert.contains(where: { $0.type == "button" && $0.label.contains("While Using") })
    else { return [] }
    return [title.label]
  }

  /// The banners on the screen; the app has never asked for the right to show one (D6.6).
  func notifications() async throws -> [String] {
    var command = HandsCommand("look")
    command.place = "board"
    command.has = "NotificationShortLookView"
    command.seconds = 0
    let banner = try await hands.send(command)
    guard banner.exists == true else { return [] }
    return [banner.label ?? ""]
  }

  private func folder(_ which: String) async throws -> String {
    String(decoding: try await simctl.run("get_app_container", [settings.bundle, which]), as: UTF8.self)
      .trimmingCharacters(in: .whitespacesAndNewlines)
  }

  private func info() async throws -> Data {
    try await simctl.program(
      ["/usr/bin/plutil", "-convert", "json", "-o", "-", "\(try await folder("app"))/Info.plist"])
  }

  private func infoValue(_ key: String) async throws -> String {
    (try JSONSerialization.jsonObject(with: try await info()) as? [String: Any])?[key] as? String ?? ""
  }

  func installedApp() async throws -> InstalledApp { try Self.app(infoJSON: try await info()) }

  static func app(infoJSON: Data) throws -> InstalledApp {
    guard let info = try JSONSerialization.jsonObject(with: infoJSON) as? [String: Any] else {
      throw SideError(.broken, "the installed app's Info.plist is no table")
    }
    func text(_ key: String) -> String { info[key] as? String ?? "" }
    return InstalledApp(
      bundleIdentifier: text("CFBundleIdentifier"), name: text("CFBundleDisplayName"),
      version: text("CFBundleShortVersionString"), lowestSystem: text("MinimumOSVersion"),
      declaredKeys: info.keys.sorted())
  }

  func backupHolds(_ data: KeptData) async throws -> Bool {
    try Self.backupHolds(data, files: try await side.reading("harness-files"), bundle: settings.bundle)
  }

  /// The files that hold such data, by the names that `Databases` and `DeviceStorage` give them, in
  /// whatever folder they lie.
  static func backupHolds(_ data: KeptData, files: [FileReading], bundle: String) throws -> Bool {
    let name =
      switch data {
      case .savedPlaces: "places.sqlite"
      case .storedTiles, .offlineRegions: "tiles.sqlite"
      case .settings: "\(bundle).plist"
      }
    let holding = files.filter { $0.path.split(separator: "/").last?.hasPrefix(name) == true }
    // Without a file "not part of the backup" would hold of nothing.
    guard !holding.isEmpty else { throw SideError(.broken, "the app keeps no file \(name): \(files.map(\.path))") }
    return holding.contains(where: \.isBackedUp)
  }
}
