import Foundation
import SunshineCore
import SunshinePlatform
import Testing

@testable import SunshineData

/// FIND-2, NETW-4, NETW-6: one search at a time, and every error of Photon is a failure.
@MainActor
struct PhotonTests {
  private let fake = FakePlatform()
  private let photon: Photon

  init() {
    photon = Photon(platform: fake.platform, scheduler: Scheduler(platform: fake.platform))
  }

  private final class Log { var results: [Result<[Place], RequestFailure>] = [] }

  private func search(_ text: String, _ log: Log) -> Cancel {
    photon.search(text, bias: LatLon(lat: 46.7, lon: 7.9)) { log.results.append($0) }
  }

  @Test func aNewSearchDropsTheOneBefore() {
    let log = Log()
    _ = search("eig", log)
    #expect(fake.http.open[0].request.url.hasPrefix("https://photon.komoot.io/api/?"))
    _ = search("eiger", log)
    #expect(fake.http.calls[0].isCancelled)
    #expect(fake.http.open.count == 1)
    fake.http.open[0].answer(body: Data(#"{"type":"FeatureCollection","features":[]}"#.utf8))
    fake.settle()
    #expect(log.results == [.success([])])
  }

  @Test(arguments: [304, 404, 429, 500])
  func everyOtherStatusIsAFailureAndIsNotRepeated(_ status: Int) {
    let log = Log()
    _ = search("eiger", log)
    fake.http.open[0].answer(status)
    fake.advance(300_000)
    #expect(log.results == [.failure(.status(status))])
    #expect(fake.http.calls.count == 1)
  }

  /// NETW-7: these parameters and no other, percent-encoded.
  @Test func theAddressHasTheTextTheRoundedCentreAndTheLimit() {
    _ = photon.search("  Kleine  ZÜRICH&co ", bias: LatLon(lat: -41.26, lon: 7.8632)) { _ in }
    let request = fake.http.open[0].request
    #expect(
      request.url == "https://photon.komoot.io/api/?q=kleine%20z%C3%BCrich%26co&lat=-41.3&lon=7.9&limit=10")
    #expect(!request.headers.keys.contains { $0.lowercased().hasPrefix("if-") })
    // No language: without the header the system would send those of the device.
    #expect(request.headers.filter { $0.key.lowercased() == "accept-language" } == ["Accept-Language": "*"])
  }

  /// NETW-6: an unreadable answer is a failure, not an answer without places.
  @Test(arguments: ["", "<html>busy</html>", "{}", #"{"type":"FeatureCollection","features":["#])
  func anUnreadableAnswerIsAFailure(_ body: String) {
    let log = Log()
    _ = search("eiger", log)
    fake.http.open[0].answer(body: Data(body.utf8))
    fake.advance(60_000)
    #expect(log.results == [.failure(.network)])
    #expect(fake.http.calls.count == 1)
  }

  @Test func anAnswerGivesItsPlacesInPhotonsOrder() {
    let log = Log()
    _ = search("eiger", log)
    let features = [("N", 2, "Eigerstrasse"), ("W", 1, "Eiger")].map { type, id, name in
      """
      {"geometry":{"type":"Point","coordinates":[8.0,46.6]},
       "properties":{"osm_type":"\(type)","osm_id":\(id),"name":"\(name)","osm_key":"natural","osm_value":"peak"}}
      """
    }
    fake.http.open[0].answer(body: Data(#"{"features":[\#(features.joined(separator: ","))]}"#.utf8))
    fake.settle()
    #expect((try? log.results.first?.get())?.map(\.osmID) == ["N2", "W1"])
  }

  @Test func aCancelledSearchAndTheEndSayNothing() {
    let log = Log()
    search("eiger", log).cancel()
    #expect(fake.http.calls[0].isCancelled)
    _ = search("eiger", log)
    photon.shutDown()
    fake.settle()
    #expect(log.results.isEmpty && fake.http.open.isEmpty)
  }

  @Test func aValueIsWrittenSoThatEveryByteArrives() {
    #expect(Photon.encoded("kleine scheidegg") == "kleine%20scheidegg")
    #expect(Photon.encoded("zürich&q=a+b/-41.3_~") == "z%C3%BCrich%26q%3Da%2Bb%2F-41.3_~")
  }
}
