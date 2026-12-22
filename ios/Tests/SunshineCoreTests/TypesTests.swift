import Foundation
import SunshineCore
import Testing

struct TypesTests {
  @Test func aTileKeyIsWrittenAndReadAsTheRequestsNameIt() {
    let key = TileKey(z: 12, x: 2137, y: 1445)
    #expect(key.description == "12/2137/1445")
    #expect(TileKey("12/2137/1445") == key)
    for bad in ["", "12/2137", "12/2137/1445/1", "12//1445", "a/b/c", " 12/2137/1445", "12/2137/01445", "+12/1/1"] {
      #expect(TileKey(bad) == nil, "\(bad)")
    }
  }

  @Test func instantsCountInMilliseconds() {
    let noon = Instant(ms: 1_766_318_400_000)
    #expect(noon + 250 - noon == 250)
    #expect(noon - 1 < noon)
    #expect((noon - 1000) + 1000 == noon)
  }

  @Test func datesAreOrderedAndWrittenAsISO() {
    #expect(CivilDate(year: 2025, month: 12, day: 21) < CivilDate(year: 2026, month: 1, day: 1))
    #expect(CivilDate(year: 2025, month: 2, day: 9) < CivilDate(year: 2025, month: 2, day: 10))
    #expect(CivilDate(year: 987, month: 2, day: 9).description == "0987-02-09")
  }

  @Test func aFixedZoneNeverChanges() {
    let zone = FixedZone(id: "Etc/GMT-1", offset: 3600)
    #expect(zone.offsetSeconds(at: Instant(ms: .min)) == 3600)
    #expect(zone.transitions(from: Instant(ms: .min), to: Instant(ms: .max)).isEmpty)
  }

  /// Europe/Zurich in 2025: summer time from 30 March to 26 October, each at 01:00 UTC.
  private static let spring = Instant(ms: 1_743_296_400_000)
  private static let autumn = Instant(ms: 1_761_440_400_000)
  private static let zurich = TableZone(
    id: "Europe/Zurich", initialOffset: 3600, rows: [.init(at: autumn, offset: 3600), .init(at: spring, offset: 7200)])

  @Test func aTableZoneGivesTheOffsetOfItsLastTransition() {
    let zone = Self.zurich
    #expect(zone.offsetSeconds(at: Instant(ms: 0)) == 3600)
    #expect(zone.offsetSeconds(at: Self.spring - 1) == 3600)
    #expect(zone.offsetSeconds(at: Self.spring) == 7200)
    #expect(zone.offsetSeconds(at: Self.autumn - 1) == 7200)
    #expect(zone.offsetSeconds(at: Self.autumn) == 3600)
    #expect(zone.offsetSeconds(at: Self.autumn + 1_000_000_000_000) == 3600)
  }

  @Test func aTableZoneGivesTheTransitionsOfARange() {
    let zone = Self.zurich
    #expect(zone.transitions(from: Instant(ms: 0), to: Instant(ms: .max)) == [Self.spring, Self.autumn])
    #expect(zone.transitions(from: Self.spring, to: Self.autumn) == [Self.spring], "the start counts, the end does not")
    #expect(zone.transitions(from: Self.spring + 1, to: Self.autumn).isEmpty)
    #expect(zone.transitions(from: Self.autumn, to: Self.autumn).isEmpty)
    #expect(zone.transitions(from: Self.autumn, to: Self.spring).isEmpty)
  }

  @Test func aTableZoneDropsRowsThatChangeNothing() {
    let zone = TableZone(
      id: "X", initialOffset: 0,
      rows: [
        .init(at: Instant(ms: 10), offset: 0), .init(at: Instant(ms: 20), offset: 60),
        .init(at: Instant(ms: 20), offset: 120), .init(at: Instant(ms: 30), offset: 120),
        .init(at: Instant(ms: 40), offset: 60), .init(at: Instant(ms: 40), offset: 120),
      ])
    #expect(zone.rows == [.init(at: Instant(ms: 20), offset: 120)])
  }

  @Test func aTableZoneSurvivesTheWayThroughJSON() throws {
    let json = try JSONEncoder().encode(Self.zurich)
    #expect(try JSONDecoder().decode(TableZone.self, from: json) == Self.zurich)
  }

  @Test func aCancelFlagReadsItsSourceEachTime() {
    #expect(!CancelFlag.never.isCancelled)
    #expect(CancelFlag { true }.isCancelled)
  }
}
