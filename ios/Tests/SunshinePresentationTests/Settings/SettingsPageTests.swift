import Foundation
import SunshineApp
import SunshineCore
import SunshineData
import SunshinePlatform
import SunshinePresentation
import SunshineState
import Testing

/// The page `Settings` with its dialogs and `Custom resolution` over a whole app (CFG-1 to CFG-3, OVL-9).
@MainActor
struct SettingsPageTests {
  private let fake = FakePlatform().withStatedHorizon()
  private let graph: AppGraph
  private var screen: ScreenModel { graph.screen }
  private var page: SettingsPageModel { graph.screen.settings }

  init() {
    graph = AppGraph(platform: fake.platform)
    graph.start(.launch)
    graph.router.open(.settings)
    fake.settle()
  }

  private func text(_ id: TestID) -> String? { screen.shown(id)?.visibleText }

  private func tap(_ id: TestID) throws { try #require(screen.shown(id), "\(id.raw)").activate() }

  /// The options of the open dialog, the marked one in brackets.
  private var options: [String] {
    screen.choice.options.rows.map { $0.isSelected == true ? "[\($0.text)]" : $0.text }
  }

  // MARK: Values (CFG-1)

  @Test func showsTheDefaultOfEachEntry() {
    #expect(text(.settingCoordinates) == "Coordinates Decimal")
    #expect(text(.settingStartAt) == "Start at Last view")
    #expect(text(.settingStartAtNote) == nil)
    #expect(text(.settingOverlayOpacityValue) == "60 %")
    #expect(page.opacity.stops[page.opacity.index] == "60 %")
    #expect(text(.settingShadeResolution) == "Shade resolution Normal")
    #expect(text(.settingCustomResolution) == nil)
    #expect(text(.settingBrowsedLimit) == "Browsed tiles limit 512 MiB")
    #expect(text(.settingReuseSearches) == "Reuse searches for 30 days")
    for id: TestID in [
      .settingKeepScreenOn, .debugSwitchTimings, .debugSwitchTiles, .debugSwitchDayState, .debugSwitchAgreement,
    ] { #expect(screen.shown(id)?.isOn == false, "\(id.raw)") }
    #expect(text(.clearSavedMessage) == nil && text(.clearBrowsedMessage) == nil)
    fake.cleanUp()
  }

  /// The table of CFG-1: every option of every choice, as the user chooses it.
  @Test(arguments: [
    (TestID.settingCoordinates, "Coordinates", ["Decimal", "Degrees, minutes, seconds", "Swiss grid LV95"]),
    (.settingStartAt, "Start at", ["Last view", "My location", "Alps overview"]),
    (.settingShadeResolution, "Shade resolution", ["Fast", "Normal", "Detailed", "Custom"]),
    (.settingBrowsedLimit, "Browsed tiles limit", ["128 MiB", "256 MiB", "512 MiB", "1024 MiB", "2048 MiB"]),
    (.settingReuseSearches, "Reuse searches for", ["1 hour", "1 day", "7 days", "30 days", "365 days"]),
  ])
  func offersAndTakesEveryOption(_ entry: TestID, _ label: String, _ texts: [String]) throws {
    for chosen in texts {
      try tap(entry)
      #expect(screen.choice.title.text == label && screen.choice.root.name == label)
      #expect(screen.choice.options.rows.map(\.text) == texts)
      #expect(screen.choice.options.rows.filter { $0.isSelected == true }.count == 1)
      try tap(.choiceOption(chosen))
      #expect(screen.dialog == nil)
      #expect(text(entry) == "\(label) \(chosen)")
      // The next start reads it as it was chosen.
      #expect(Settings(platform: fake.platform).values == graph.settings.values)
      try tap(entry)
      #expect(options == texts.map { $0 == chosen ? "[\($0)]" : $0 })
      let before = graph.settings.values
      try tap(.choiceDialogCancel)
      #expect(screen.dialog == nil && graph.settings.values == before)
    }
    fake.cleanUp()
  }

  @Test func turnsEachSwitchOnAndOff() throws {
    let switches: [(TestID, KeyPath<SettingsValues, Bool>)] = [
      (.settingKeepScreenOn, \.keepScreenOn), (.debugSwitchTimings, \.debugTimings), (.debugSwitchTiles, \.debugTiles),
      (.debugSwitchDayState, \.debugDayState), (.debugSwitchAgreement, \.debugAgreement),
    ]
    for (id, value) in switches {
      for on in [true, false] {
        try tap(id)
        #expect(screen.shown(id)?.isOn == on && graph.settings.values[keyPath: value] == on, "\(id.raw)")
      }
    }
    fake.cleanUp()
  }

  @Test func movesTheOpacityInItsStops() {
    #expect(page.opacity.stops == ["20 %", "30 %", "40 %", "50 %", "60 %", "70 %", "80 %", "90 %"])
    for (stop, value) in page.opacity.stops.enumerated() {
      page.opacity.onMove?(stop, true)
      #expect(text(.settingOverlayOpacityValue) == value)
      #expect(page.opacity.index == stop && graph.settings.values.overlayOpacityPercent == 20 + 10 * stop)
    }
    fake.cleanUp()
  }

  // MARK: Custom resolution (OVL-9)

  @Test func changesTheCustomResolutionWhenItsPageIsLeft() throws {
    graph.settings.set(.shadeResolution, .custom)
    #expect(text(.settingCustomResolution) == "Custom resolution 2 pt, 5 min")
    let custom = screen.customResolution
    #expect(custom.cell.stops == ["1 pt", "2 pt", "3 pt", "4 pt", "5 pt", "6 pt", "7 pt", "8 pt"])
    #expect(custom.step.stops == ["5 min", "10 min", "15 min", "20 min", "30 min"])
    // By its arrow, and by the way that the swipe from the edge takes.
    for (leave, cell, step) in [
      ({ try tap(.customResolutionBack) }, 3, 4), ({ screen.back() }, 7, 1),
    ] as [(() throws -> Void, Int, Int)] {
      let before = graph.settings.values
      try tap(.settingCustomResolution)
      #expect(custom.cell.index == Int(before.custom.cellPt) - 1)
      custom.cell.onMove?(cell, true)
      custom.step.onMove?(step, true)
      #expect(text(.customSunShadeCellValue) == custom.cell.stops[cell])
      #expect(text(.customSunShadeStepValue) == custom.step.stops[step])
      #expect(graph.settings.values == before)
      try leave()
      #expect(screen.page == .settings)
      #expect(
        text(.settingCustomResolution) == "Custom resolution \(custom.cell.stops[cell]), \(custom.step.stops[step])")
    }
    #expect(graph.settings.values.resolution == Resolution(cellPt: 8, stepMinutes: 10))
    #expect(Settings(platform: fake.platform).values == graph.settings.values)
    fake.cleanUp()
  }

  // MARK: Clearing (CFG-2, REG-7)

  @Test func saysWhatClearingTheSavedPlacesDid() throws {
    fake.storage.onCheckpoint { if $0 == .removePlaces { throw SQLiteError.diskFull } }
    try tap(.clearSavedButton)
    #expect(screen.dialog == nil)
    fake.settle()
    #expect(text(.clearSavedMessage) == "Saved places could not be cleared. Try again.")
    fake.storage.onCheckpoint(nil)
    try tap(.clearSavedButton)
    // Until the answer nothing is said, so that the same one is announced again.
    #expect(text(.clearSavedMessage) == nil)
    fake.settle()
    #expect(text(.clearSavedMessage) == "Saved places cleared")
    #expect(screen.announcements.map(\.text) == ["Saved places cleared"])
    graph.router.back()
    graph.router.open(.settings)
    #expect(text(.clearSavedMessage) == nil)
    fake.cleanUp()
  }

  @Test func saysWhatClearingTheBrowsedTilesDid() throws {
    fake.storage.onCheckpoint { if $0 == .removeTiles { throw SQLiteError.diskFull } }
    try tap(.clearBrowsedButton)
    fake.settle()
    #expect(text(.clearBrowsedMessage) == "Browsed tiles could not be cleared")
    fake.storage.onCheckpoint(nil)
    try tap(.clearBrowsedButton)
    fake.settle()
    #expect(text(.clearBrowsedMessage) == "Browsed tiles cleared")
    fake.cleanUp()
  }

  /// REG-7: a lower limit removes tiles at once; the store has the stored limit from the start.
  @Test func givesTheTileStoreItsLimit() throws {
    let key = TileKey(z: 5, x: 16, y: 11)
    func hasTile(_ graph: AppGraph) -> Bool {
      var tile: KeptTile?
      graph.tiles.read(.map, key) { tile = $0 }
      fake.settle()
      return tile != nil
    }
    func keepTile(mib: Int) throws {
      let answer = Answer(status: 200, headers: [:], body: Data([1]), receivedAt: fake.clock.now)
      graph.tiles.keep(.map, key, answer) { _ in }
      fake.settle()
      // As large as the store believes: a tile of that size is no test's matter.
      try #require(graph.databases.tiles).run("UPDATE tiles SET bytes = ?", [.integer(Int64(mib) << 20)])
    }
    try keepTile(mib: 300)
    graph.settings.set(.coordinates, .dms)
    #expect(hasTile(graph))
    graph.settings.set(.browsedLimitMiB, 256)
    fake.settle()
    #expect(!hasTile(graph))

    try keepTile(mib: 300)
    let next = AppGraph(platform: fake.platform)
    fake.settle()
    #expect(!hasTile(next))
    fake.cleanUp()
  }

  // MARK: About (CFG-3)

  @Test func opensTheFirstAddressOfEachLine() throws {
    #expect(text(.aboutVersion) == "Sunshine \(Identity.version)")
    let lines: [(TestID, String, String)] = [
      (.aboutLicence, "Licence: Apache-2.0", "https://www.apache.org/licenses/LICENSE-2.0"),
      (
        .aboutMapAttribution, "Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)",
        "https://www.openstreetmap.org/copyright"
      ),
      (
        .aboutElevationAttribution, "Elevation: © Mapterhorn and its sources", "https://mapterhorn.com/attribution/"
      ),
      (
        .aboutSearchAttribution, "Search: Photon by komoot, © OpenStreetMap contributors", "https://photon.komoot.io/"
      ),
    ]
    for (id, line, _) in lines {
      #expect(text(id) == line && screen.shown(id)?.role == .link)
      try tap(id)
    }
    #expect(fake.system.opened == lines.map(\.2))
    #expect(screen.page == .settings)
    fake.cleanUp()
  }

  @Test func saysThatTheNoticesAreMissing() throws {
    try tap(.aboutOpenSourceLicences)
    #expect(screen.licences.works.visibleText == "The licence notices could not be loaded.")
    try tap(.licencesDialogClose)
    #expect(screen.dialog == nil)
    fake.cleanUp()
  }

  /// Every work of the app's own `licences.json`, with all the words of its notice.
  @Test func showsTheNoticesOfEveryBundledWork() throws {
    let file = URL(filePath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
      .deletingLastPathComponent().deletingLastPathComponent().appending(path: "App/Resources/licences.json")
    let data = try Data(contentsOf: file)
    let json = try #require(JSONSerialization.jsonObject(with: data) as? [String: [[String: String]]])
    let works = try #require(json["works"])
    let graph = AppGraph(platform: fake.platform, licences: data)
    graph.router.open(.settings)
    graph.router.present(.licences)
    let rows = graph.screen.licences.works.rows
    #expect(rows.count == works.count && rows.count >= 5)
    for (row, work) in zip(rows, works) {
      let expected = ["name", "version", "licence", "address", "text"].map { work[$0] ?? "" }.joined(separator: " ")
      #expect(row.visibleText == expected.split(whereSeparator: \.isWhitespace).joined(separator: " "))
    }
    fake.cleanUp()
  }
}
