import Foundation
import SunshineCore
import SunshineData
import SunshineEngine
import SunshinePlatform
import Testing

@testable import SunshineState

/// The search page's text, entries and notice, and what a choice does (FIND-1 to FIND-8).
@MainActor
struct SearchStateTests {
  private let fake = FakePlatform()
  private let connectivity: Connectivity
  private let settings: Settings
  private let camera: CameraState
  private let router = Router()
  private let places: Places
  private let search: SearchState

  init() {
    let platform = fake.platform
    connectivity = Connectivity(platform: platform)
    settings = Settings(platform: platform)
    camera = CameraState(platform: platform)
    camera.viewChanged(widthPt: 400, heightPt: 800)
    camera.set(Camera(centre: LatLon(lat: 46.6863, lon: 7.8632), zoom: 12), animated: false)
    let location = LocationState(platform: platform, settings: settings, camera: camera, router: router)
    places = Places(platform: platform, database: Databases(platform: platform).places)
    search = SearchState(
      platform: platform, photon: Photon(platform: platform, scheduler: Scheduler(platform: platform)),
      places: places, settings: settings, connectivity: connectivity, camera: camera,
      startView: StartView(platform: platform, settings: settings, camera: camera, location: location), router: router)
    router.onPage { [search, camera] in
      if $0 == .search { search.opened(over: camera.area) } else { search.closed() }
    }
    open()
  }

  private static let eiger = Place(
    osmID: "N1", title: "Eiger", line: "peak · Grindelwald", position: LatLon(lat: 46.57763, lon: 8.00547))
  private static let street = Place(
    osmID: "W2", title: "Eigerstrasse", line: "street", position: LatLon(lat: 46.68377, lon: 7.84393))

  private func open() {
    router.open(.search)
    fake.settle()
  }

  private func type(_ text: String, waitMs: Int64 = 0) {
    search.type(text)
    fake.settle()
    if waitMs > 0 { fake.advance(waitMs) }
  }

  private func save(_ found: [Place], to text: String, daysAgo: Int64 = 1) {
    let received = fake.clock.now - daysAgo * 86_400_000
    places.save(answer: found, to: text, bias: camera.camera.centre, receivedAt: received)
    fake.settle()
  }

  private var titles: [String] { search.entries.map(\.title) }

  private static let answer = Data(
    """
    {"features":[
      {"geometry":{"coordinates":[8.00547,46.57763]},
       "properties":{"osm_type":"N","osm_id":1,"osm_value":"peak","name":"Eiger","city":"Grindelwald"}},
      {"geometry":{"coordinates":[7.84393,46.68377]},
       "properties":{"osm_type":"W","osm_id":2,"osm_value":"residential","name":"Eigerstrasse"}}]}
    """.utf8)

  // MARK: Typing (FIND-2, FIND-5)

  @Test func showsTheSavedPlacesAtOnceAndAsksOnceAfterThePause() {
    save([Self.eiger, Self.street], to: "other")
    type("eig")
    #expect(titles == ["Eigerstrasse", "Eiger"] && !search.showsRecent)
    fake.advance(200)
    type("eige")
    fake.advance(299)
    #expect(fake.http.calls.isEmpty)
    fake.advance(1)
    #expect(fake.http.calls.count == 1 && search.notice == .searching && !search.noneFound)
    fake.http.open[0].answer(body: Self.answer)
    fake.settle()
    // The answer's order, not that of the distances.
    #expect(titles == ["Eiger", "Eigerstrasse"] && search.notice == nil)
    #expect(search.entries[0].line == "peak · Grindelwald")
    fake.cleanUp()
  }

  @Test func aChangeOfTheTextDropsTheRequestBefore() {
    type("eig", waitMs: 300)
    #expect(fake.http.open.count == 1)
    type("eige")
    #expect(fake.http.calls[0].isCancelled && search.notice == nil)
    fake.advance(300)
    #expect(fake.http.open.count == 1)
    fake.cleanUp()
  }

  @Test func aSavedAnswerCountsWhileItIsYoungEnough() {
    save([Self.eiger], to: "eiger", daysAgo: 29)
    save([], to: "nothing", daysAgo: 2)
    type(" EIGER ", waitMs: 300)
    #expect(titles == ["Eiger"] && fake.http.calls.isEmpty)
    type("nothing", waitMs: 300)
    #expect(search.noneFound && titles.isEmpty && fake.http.calls.isEmpty)
    settings.set(.reuseSearchesHours, 24)
    type("eiger", waitMs: 300)
    #expect(fake.http.calls.count == 1)
    fake.cleanUp()
  }

  @Test func twoCharactersAreNotAskedFor() {
    save([Self.eiger], to: "other")
    type(" ei ", waitMs: 2000)
    #expect(titles == ["Eiger"] && search.notice == nil)
    type("zz", waitMs: 2000)
    #expect(titles.isEmpty && !search.noneFound && fake.http.calls.isEmpty)
    fake.cleanUp()
  }

  @Test func coordinatesAreOneEntryWithoutARequest() {
    type("46.6863, 7.8632", waitMs: 2000)
    #expect(search.entries.map(\.line) == ["coordinates"] && titles == ["46.6863, 7.8632"])
    #expect(search.entries[0].distance == 0 && search.notice == nil && fake.http.calls.isEmpty)
    fake.cleanUp()
  }

  // MARK: The notice line (FIND-3, NETW-8)

  @Test func theNetworkDecidesAnew() {
    save([Self.eiger], to: "other")
    type("eig", waitMs: 300)
    #expect(search.notice == .searching)
    fake.connectivity.set(online: false)
    fake.settle()
    #expect(search.notice == .offline && titles == ["Eiger"] && fake.http.open.isEmpty)
    type("zzz", waitMs: 2000)
    #expect(search.notice == .offline && search.noneFound && fake.http.calls.count == 1)
    fake.connectivity.set(online: true)
    fake.settle()
    #expect(search.notice == nil && !search.noneFound)
    fake.advance(300)
    #expect(fake.http.calls.count == 2)
    fake.cleanUp()
  }

  @Test func aFailureKeepsTheSavedPlacesAndIsNotRepeated() {
    save([Self.eiger], to: "other")
    type("eig", waitMs: 300)
    fake.http.open[0].answer(500)
    fake.advance(60_000)
    #expect(search.notice == .unavailable && titles == ["Eiger"] && !search.noneFound)
    type("zzz", waitMs: 300)
    fake.http.open[0].fail(.network)
    fake.settle()
    #expect(search.notice == .unavailable && search.noneFound && fake.http.calls.count == 2)
    fake.cleanUp()
  }

  // MARK: Choosing (FIND-7)

  @Test func aPlaceMovesTheMapAtOnceAndClosesThePage() {
    save([Self.eiger], to: "other")
    type("eig")
    search.choose(search.entries[0])
    #expect(router.page == .map && !camera.isInMotion)
    #expect(camera.camera == Camera(centre: Self.eiger.position, zoom: 13))
    fake.cleanUp()
  }

  @Test func anExtentThatDoesNotFitGetsASmallerZoom() {
    let wide = Place(
      osmID: "R1", title: "Wide", line: "", position: LatLon(lat: 46.7, lon: 8),
      extent: Place.Extent(west: 7, south: 46, east: 9, north: 47))
    save([wide], to: "other")
    type("wide")
    search.choose(search.entries[0])
    #expect(camera.camera.zoom < 13 && camera.camera.zoom > 5)
    fake.cleanUp()
  }

  // MARK: Recent entries (FIND-8)

  @Test func recordsTheChoiceElseTheText() {
    save([Self.eiger], to: "other")
    type("eig")
    search.choose(search.entries[0])
    open()
    #expect(search.text.isEmpty && search.showsRecent && titles == ["Eiger"])
    #expect(search.entries[0].distance == 0)
    type("  jungfrau   joch ")
    #expect(!search.showsRecent)
    router.back()
    open()
    #expect(titles == ["jungfrau joch", "Eiger"] && search.entries[0].line == "search")
    #expect(search.entries[0].distance == nil)
    router.back()
    open()
    type("46.6863, 7.8632")
    search.choose(search.entries[0])
    open()
    #expect(titles == ["jungfrau joch", "Eiger"])
    // A recent text is as if typed.
    search.choose(search.entries[0])
    fake.advance(300)
    #expect(search.text == "jungfrau joch" && router.page == .search && fake.http.calls.count == 1)
    type("   ")
    #expect(search.showsRecent && titles == ["jungfrau joch", "Eiger"])
    fake.cleanUp()
  }

  @Test func nothingComesAfterThePageHasClosed() {
    type("eiger")
    router.back()
    fake.advance(5000)
    #expect(fake.http.calls.isEmpty && search.notice == nil)
    search.clearSaved { #expect($0) }
    open()
    #expect(titles.isEmpty && search.showsRecent && !search.noneFound)
    fake.cleanUp()
  }
}
