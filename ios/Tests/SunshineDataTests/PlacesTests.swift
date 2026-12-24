import Foundation
import SunshineCore
import SunshinePlatform
import Testing

@testable import SunshineData

/// FIND-5, FIND-8 and CFG-2 as far as the storage goes, on a real database.
@MainActor
struct PlacesTests {
  private static let interlaken = LatLon(lat: 46.6863, lon: 7.8632)
  private static let day: Int64 = 86_400_000

  private let fake = FakePlatform()
  private let places: Places

  init() throws {
    places = Places(platform: fake.platform, database: try fake.storage.database("places.sqlite"))
  }

  private func place(_ id: String, _ title: String, north metres: Double = 0) -> Place {
    Place(
      osmID: id, title: title, line: "peak",
      position: destination(from: Self.interlaken, bearingDegrees: 0, metres: metres))
  }

  private func save(_ found: [Place], to text: String, ageMs: Int64 = 0) {
    places.save(answer: found, to: text, bias: Self.interlaken, receivedAt: fake.clock.now - ageMs)
  }

  private func answer(
    _ text: String, bias: LatLon = interlaken, maxAge: Int64 = 30 * day, in places: Places? = nil
  ) -> [Place]? {
    var found: [Place]?
    (places ?? self.places).answer(to: text, bias: bias, maxAgeMs: maxAge) { found = $0 }
    fake.settle()
    return found
  }

  private func matching(_ words: String) -> [String] {
    var found: [Place] = []
    places.matching(words, near: Self.interlaken) { found = $0 }
    fake.settle()
    return found.map(\.osmID)
  }

  private func recent(in places: Places? = nil) -> [RecentEntry] {
    var found: [RecentEntry] = []
    (places ?? self.places).recent { found = $0 }
    fake.settle()
    return found
  }

  private func count(_ table: String) throws -> Int64 {
    fake.settle()
    let database = try fake.storage.database("places.sqlite")
    defer { database.close() }
    return try database.query("SELECT COUNT(*) FROM \(table)") { $0[0].integer ?? -1 }[0]
  }

  @Test func everythingComesBackAfterARestart() throws {
    var eiger = place("N1", "Eiger", north: 16_000)
    eiger.extent = Place.Extent(west: 8, south: 46.5, east: 8.1, north: 46.6)
    save([eiger, place("N2", "Mönch")], to: "eiger")
    places.record(.place(eiger))
    places.record(.text("mönch"))
    fake.settle()
    fake.storage.closeAll()
    let next = Places(platform: fake.platform, database: try fake.storage.database("places.sqlite"))
    #expect(answer("eiger", in: next) == [eiger, place("N2", "Mönch")])
    #expect(recent(in: next) == [.text("mönch"), .place(eiger)])
    var found: [Place] = []
    next.matching("eig", near: Self.interlaken) { found = $0 }
    fake.settle()
    #expect(found == [eiger])
  }

  @Test func anAnswerIsFoundByTheTextAndTheBiasAsTheyAreSent() {
    save([place("N1", "Kleine Scheidegg")], to: " Kleine  SCHEIDEGG ")
    #expect(answer("kleine scheidegg", bias: LatLon(lat: 46.7, lon: 7.9))?.count == 1)
    #expect(answer("kleine scheidegg", bias: LatLon(lat: 46.6, lon: 7.9)) == nil)
    #expect(answer("kleine") == nil)
    save([], to: "zermatt")
    #expect(answer("zermatt") == [])
  }

  @Test func onlyAnAnswerYoungerThanTheLimitIsReused() {
    save([], to: "young", ageMs: Self.day - 1)
    save([], to: "old", ageMs: Self.day)
    save([], to: "future", ageMs: -1)
    #expect(answer("young", maxAge: Self.day) == [])
    #expect(answer("old", maxAge: Self.day) == nil && answer("old") == [])
    #expect(answer("future") == nil)
    save([place("N1", "Eiger")], to: "old")
    #expect(answer("old", maxAge: Self.day)?.count == 1)
  }

  @Test func aMapObjectIsSavedOnceAsItCameLast() throws {
    save([place("N1", "Eiger"), place("N1", "Eiger")], to: "eig")
    save([place("N1", "Eiger (3967 m)")], to: "eiger")
    #expect(try count("places") == 1 && count("answers") == 2)
    #expect(matching("3967") == ["N1"])
    // The answer before stays as it came.
    #expect(answer("eig")?.first?.title == "Eiger")
  }

  @Test func theSavedMatchesAreTheNearestFirst() {
    save(
      [place("N1", "Eiger", north: 16_000), place("W2", "Eigerstrasse", north: 1500), place("N3", "Mönch")], to: "e")
    #expect(matching("eig") == ["W2", "N1"])
    #expect(matching("MON") == ["N3"] && matching("iger").isEmpty && matching(" ").isEmpty && matching("%").isEmpty)
  }

  /// `matching` decides in the database what `matches` decides on a place.
  @Test func theDatabaseMatchesAsTheCoreDoes() {
    let titles = ["Kleine Scheidegg", "Grosse Scheidegg", "Große Scheidegg", "Dent d’Hérens", "St. Moritz", "Tromsø"]
    let all = titles.enumerated().map { place("N\($0.offset)", $0.element, north: Double($0.offset) * 1000) }
    save(all, to: "all")
    for words in ["sch kl", "scheidegg", "eidegg", "gross", "GROß", "d'h", "st m", "moritz st", "tromso", "kleine gr"] {
      #expect(matching(words) == all.filter { matches($0, words: words) }.map(\.osmID), "\(words)")
    }
  }

  /// C-R18 of the Android report: near objects of one name fill the list before they are merged.
  @Test func manyObjectsOfOneNameKeepNoFartherMatchOffTheList() {
    save((0..<25).map { place("N\($0)", "Hotel", north: Double($0)) }, to: "a")
    save((0..<12).map { place("W\($0)", "Hotel \($0)", north: 1000 + Double($0) * 1000) }, to: "b")
    #expect(matching("hotel") == ["N0"] + (0..<9).map { "W\($0)" })
  }

  @Test func thoseSavedLongestAgoAreRemovedBeyondTheLimit() throws {
    let database = try fake.storage.database("places.sqlite")
    try PlacesTables.create(in: database)
    let first = fake.clock.now - Self.day
    // Written in the reverse order: the time decides, not the order of the writes.
    try database.transaction {
      for n in (0..<20_000).reversed() {
        try PlacesTables.save(
          [place("N\(n)", "Generated \(n)")], to: "generated \(n)", bias: Self.interlaken, receivedAt: first + Int64(n),
          in: database)
      }
      try PlacesTables.trim(in: database)
    }
    #expect(try count("places") == 20_000 && count("answers") == 20_000)
    // Saved again, the place of number 0 is the newest; so number 1 is the oldest.
    save([place("N0", "Generated 0")], to: "one more")
    #expect(try count("places") == 20_000 && count("answers") == 20_000)
    #expect(answer("generated 0") == nil && answer("generated 1")?.count == 1)
    save([place("N20000", "Generated 20000")], to: "another")
    #expect(matching("0").contains("N0") && matching("20000") == ["N20000"] && !matching("1").contains("N1"))
    #expect(try count("places") == 20_000 && count("answers") == 20_000)

    let stopwatch = fake.clock.stopwatch()
    #expect(matching("gen").count == 10)
    print("timing: a match of all 20 000 saved places: \(Int(stopwatch())) ms")
  }

  @Test func theFiveMostRecentEntriesAreKept() throws {
    for n in 1...7 { places.record(.text("text \(n)")) }
    places.record(.text("TEXT 5"))
    #expect(recent() == [5, 7, 6, 4, 3].map { .text("text \($0)") })
    // One that cannot be read is left out, and the others stay.
    let database = try fake.storage.database("places.sqlite")
    try database.run("UPDATE recent SET entry = ? WHERE position = 1", [.blob(Data("{".utf8))])
    #expect(recent().count == 4)
    places.record(.text("new"))
    #expect(recent().count == 5)
  }

  @Test func clearingRemovesAllThree() throws {
    save([place("N1", "Eiger")], to: "eiger")
    places.record(.text("eiger"))
    var isGone: Bool?
    places.clear { isGone = $0 }
    fake.settle()
    #expect(isGone == true)
    #expect(try count("places") == 0 && count("answers") == 0 && count("recent") == 0)
    #expect(fake.storage.checkpoints == [.removePlaces])
    for name in ["places.sqlite", "places.sqlite-wal"] {
      let bytes = try Data(contentsOf: URL(filePath: "\(fake.storage.folder)/\(name)"))
      #expect(bytes.range(of: Data("Eiger".utf8)) == nil && bytes.range(of: Data("eiger".utf8)) == nil, "\(name)")
    }
  }

  @Test func aRemovalThatFailsLeavesEverything() throws {
    save([place("N1", "Eiger")], to: "eiger")
    places.record(.text("eiger"))
    fake.storage.onCheckpoint { _ in throw SQLiteError.diskFull }
    var isGone: Bool?
    places.clear { isGone = $0 }
    fake.settle()
    #expect(isGone == false)
    #expect(try count("places") == 1 && count("answers") == 1 && count("recent") == 1)
  }

  @Test func withoutADatabaseNothingIsSavedAndNothingFails() {
    let places = Places(platform: fake.platform, database: nil)
    places.save(answer: [], to: "eiger", bias: Self.interlaken, receivedAt: fake.clock.now)
    places.record(.text("eiger"))
    var isGone: Bool?
    places.clear { isGone = $0 }
    #expect(answer("eiger", in: places) == nil && recent(in: places).isEmpty && isGone == true)
  }
}
