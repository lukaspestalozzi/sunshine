import SunshineCore
import Testing

@testable import SunshineHarness

@Suite("The request checks")
struct NetworkChecksTests {
  /// A log written by hand: `>a 0` sends a at 0 ms, `<a 5` ends it, `offline a 5` fails it offline,
  /// `launch` begins the next launch.
  private func log(_ events: String...) -> [LoggedRequest] {
    var log = RequestLog()
    var launch = 1
    var places: [Substring: Int] = [:]
    for event in events {
      let words = event.split(separator: " ")
      let at = Instant(ms: Int64(words.last ?? "") ?? 0)
      switch words[0] {
      case "launch": launch += 1
      case "offline": log.end(places[words[1]]!, .failed(.offline), at: at)
      case let word where word.hasPrefix(">"):
        let url = "https://photon.komoot.io/api/?q=\(word.dropFirst())"
        places[word.dropFirst()] = log.add(url: url, headers: [:], at: at, launch: launch).index
      case let word: log.end(places[word.dropFirst()]!, .answered(status: 200), at: at)
      }
    }
    return log.entries
  }

  @Test("requests at one instant are in progress together unless one has ended before the other")
  func inProgress() {
    #expect(NetworkChecks.mostInProgress([])?.count == nil)
    #expect(NetworkChecks.mostInProgress(log(">a 0", "<a 0", ">b 0", "<b 0"))?.count == 1)
    #expect(NetworkChecks.mostInProgress(log(">a 0", ">b 0", "<a 0", "<b 0"))?.count == 2)
    let most = NetworkChecks.mostInProgress(log(">a 0", ">b 1", "<a 2", ">c 2", ">d 3", "<b 3", ">e 4"))
    #expect(most?.count == 3 && most?.at.url.hasSuffix("d") == true)
    #expect(NetworkChecks.mostInProgress(log(">a 0", ">b 0", "offline a 0", "offline b 0", ">c 1"))?.count == 1)
  }

  @Test("a window has its beginning and not its end, and stays in one launch")
  func windows() {
    let requests = log(">a 0", ">b 999", ">c 1000", "launch", ">d 1001", ">e 1500")
    #expect(NetworkChecks.mostSent(requests, inMs: 999)?.count == 2)
    #expect(NetworkChecks.mostSent(requests, inMs: 1000)?.count == 2)
    #expect(NetworkChecks.mostSent(requests, inMs: 1000)?.from.index == 0)
    #expect(NetworkChecks.mostSent(requests, inMs: 1001)?.count == 3)
    #expect(NetworkChecks.mostSent(requests, inMs: 60_000)?.count == 3)
    #expect(NetworkChecks.mostSent([], inMs: 1000)?.count == nil)
  }

  @Test("the gaps between requests")
  func gaps() { #expect(NetworkChecks.gaps(log(">a 0", ">b 1000", ">c 3500")) == [1000, 2500]) }

  @Test("an address and its form")
  func forms() {
    let tile = "https://tile.opentopomap.org/<z>/<x>/<y>.png"
    #expect(NetworkChecks.hasForm("https://tile.opentopomap.org/13/4274/2891.png", tile))
    #expect(NetworkChecks.hasForm("https://tile.opentopomap.org/1/2/3.png.png", tile))
    for other in [
      "http://tile.opentopomap.org/13/4274/2891.png", "https://tile.opentopomap.org/13/4274/2891.png?v=1",
      "https://tile.opentopomap.org/13//2891.png", "https://tile.opentopomap.org/13/4274/2891.webp",
      "https://tile.opentopomap.org/1/13/4274/2891.png", "https://tile.opentopomap.org/13/4274/.png",
    ] { #expect(!NetworkChecks.hasForm(other, tile), "\(other)") }
    let search = "https://photon.komoot.io/api/?<name1>=<value1>&<name2>=<value2>"
    #expect(NetworkChecks.hasForm("https://photon.komoot.io/api/?q=kleine%20s&lat=46.7", search))
    #expect(!NetworkChecks.hasForm("https://photon.komoot.io/api/?q=kleine%20s", search))
    #expect(!NetworkChecks.hasForm("https://photon.komoot.io/api/?q=a&lat=46.7&lon=7", search))
  }

  @Test("the parameters of an address")
  func parameters() {
    let found = [(name: "q", value: "eiger"), (name: "lat", value: "46.70"), (name: "lat", value: "46.7")]
    let difference = { (expected: [(name: String, value: String)]) in
      NetworkChecks.difference(Array(found.prefix(2)), from: expected)
    }
    #expect(difference([("lat", "46.7"), ("q", "eiger")]) == nil)
    #expect(difference([("lat", "46.7"), ("q", "Eiger")]) != nil)
    #expect(difference([("q", "eiger")]) != nil)
    #expect(difference([("q", "eiger"), ("lat", "46.7"), ("lon", "7.9")]) != nil)
    #expect(NetworkChecks.difference(found, from: [("q", "eiger"), ("lat", "46.7")]) == "`lat` 2 times")
  }

  @Test(
    "a coordinate with 2 or more decimals, rounded or cut off, percent-encoded or not",
    arguments: [
      ("https://a/?lat=46.69", "46.69"), ("https://a/?lat=46.68", "46.68"), ("https://a/?p=46%2E6863", "46.6863"),
      ("https://a/?lat=46.7&lon=7.9", nil), ("https://a/?lat=46.70", nil), ("https://a/?lon=-7.8632", "7.8632"),
      ("https://a/?p=7.86,1", "7.86"), ("https://a/146.69/2.png", nil), ("https://a/13/4274/2891.png", nil),
      ("https://a/?lat=46.686298", "46.686298"), ("https://a/?lat=46.68649", nil), ("https://a/?lat=46.6864", nil),
    ] as [(String, String?)])
  func coordinates(_ url: String, _ expected: String?) {
    var log = RequestLog()
    let request = log.add(url: url, headers: [:], at: Instant(ms: 0), launch: 1)
    #expect(NetworkChecks.coordinate(of: LatLon(lat: 46.6863, lon: 7.8632), in: request) == expected)
    let inHeader = log.add(url: "https://a/", headers: ["X-Place": url], at: Instant(ms: 0), launch: 1)
    #expect(NetworkChecks.coordinate(of: LatLon(lat: 46.6863, lon: 7.8632), in: inHeader) == expected)
  }
}
