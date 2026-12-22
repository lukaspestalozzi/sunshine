import Foundation
import SunshineApp
import SunshineCore
import SunshinePlatform
import SunshinePresentation
import SunshineState
import Testing

/// The page `Search` over a whole app (FIND-1, FIND-3, FIND-4, FIND-7, FIND-8).
@MainActor
struct SearchPageTests {
  private let fake = FakePlatform().withStatedHorizon()
  private let graph: AppGraph
  private var screen: ScreenModel { graph.screen }
  private var page: SearchPageModel { graph.screen.search }

  init() {
    fake.http.answer { request in
      guard request.url.hasPrefix("https://photon.komoot.io/") else {
        return .answer(status: 404, headers: [:], body: Data())
      }
      return .answer(status: 200, headers: [:], body: request.url.contains("q=zzz") ? Self.nothing : Self.answer)
    }
    graph = AppGraph(platform: fake.platform)
    graph.screen.windowChanged(LayoutSize(width: 400, height: 850), insets: LayoutInsets())
    graph.start(.launch)
    graph.camera.set(Camera(centre: LatLon(lat: 46.6863, lon: 7.8632), zoom: 12), animated: false)
    fake.advance(1000)
    open()
  }

  nonisolated private static let nothing = Data(#"{"features":[]}"#.utf8)
  nonisolated private static let answer = Data(
    """
    {"features":[
      {"geometry":{"coordinates":[8.00547,46.57763]},
       "properties":{"osm_type":"N","osm_id":1,"osm_value":"peak","name":"Eiger","city":"Grindelwald"}},
      {"geometry":{"coordinates":[7.84393,46.68377]},
       "properties":{"osm_type":"W","osm_id":2,"osm_value":"residential","name":"Eigerstrasse"}}]}
    """.utf8)

  private func open() {
    graph.router.open(.search)
    fake.advance(1000)
  }

  private func type(_ text: String) {
    page.field.typed = text
    fake.advance(1000)
  }

  private func text(_ id: TestID) -> String? { screen.shown(id)?.visibleText }
  private func tap(_ id: TestID) throws { try #require(screen.shown(id), "\(id.raw)").activate() }

  @Test func opensWithAnEmptyFieldAndTheKeyboard() {
    #expect(text(.searchField) == "Search places or coordinates" && page.field.isFocused)
    for id: TestID in [.searchClear, .searchNotice, .searchNoneFound, .searchRecentHeading, .searchAttribution] {
      #expect(text(id) == nil, "\(id.raw)")
    }
    fake.cleanUp()
  }

  @Test func showsTheEntriesWithTheirPartsAndTheAttribution() throws {
    type("eiger")
    #expect(text(.searchField) == "eiger" && page.field.value == "eiger")
    #expect(text(.searchResult(1)) == "Eiger peak · Grindelwald 16 km")
    #expect(text(.searchResultDistance(2)) == "1.5 km" && text(.searchResult(3)) == nil)
    #expect(text(.searchAttribution) == "Search: Photon by komoot, © OpenStreetMap contributors")
    #expect(text(.searchRecentHeading) == nil && text(.searchNotice) == nil)
    page.field.onSubmit?()
    #expect(!page.field.isFocused && page.results.rows.count == 2)
    let first = page.results.rows[0]
    type("eige")
    #expect(page.results.rows[0] === first)
    try tap(.searchClear)
    #expect(page.field.text.isEmpty && text(.searchClear) == nil && page.field.isFocused)
    #expect(page.results.rows.isEmpty)
    type("zzz")
    #expect(text(.searchNoneFound) == "No places found" && text(.searchAttribution) == nil)
    fake.cleanUp()
  }

  @Test func aChoiceClosesThePageAndIsTheFirstRecentEntry() throws {
    type("eiger")
    try tap(.searchResult(1))
    #expect(screen.page == .map && !page.field.isFocused)
    #expect(graph.camera.camera == Camera(centre: LatLon(lat: 46.57763, lon: 8.00547), zoom: 13))
    fake.advance(1000)
    open()
    type("eig")
    graph.router.back()
    fake.advance(1000)
    open()
    #expect(text(.searchRecentHeading) == "Recent" && text(.searchAttribution) == nil)
    #expect(page.results.rows.map(\.visibleText) == ["eig search", "Eiger peak · Grindelwald 0 m"])
    #expect(text(.searchRecentDistance(1)) == nil && text(.searchResult(1)) == nil)
    page.field.onFocus?(false)
    try tap(.searchRecent(1))
    fake.advance(1000)
    #expect(page.field.text == "eig" && page.field.isFocused && text(.searchRecentHeading) == nil)
    #expect(text(.searchResultTitle(1)) == "Eiger")
    fake.cleanUp()
  }

  @Test func theNoticeLineSaysWhereTheEntriesComeFrom() {
    fake.connectivity.set(online: false)
    type("eiger")
    #expect(text(.searchNotice) == "Offline · showing saved places" && text(.searchNoneFound) == "No places found")
    fake.http.answer { _ in nil }
    fake.connectivity.set(online: true)
    fake.advance(1000)
    #expect(text(.searchNotice) == "Searching…" && text(.searchNoneFound) == nil)
    fake.advance(10_000)
    #expect(text(.searchNotice) == "Search unavailable · showing saved places")
    #expect(text(.searchNoneFound) == "No places found")
    fake.cleanUp()
  }
}
