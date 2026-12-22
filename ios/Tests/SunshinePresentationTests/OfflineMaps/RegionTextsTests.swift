import SunshineCore
import SunshineState
import Testing

@testable import SunshinePresentation

/// How the page `Offline maps` writes its values (REG-3, REG-6, KEEP-4).
struct RegionTextsTests {
  @Test(
    arguments: [
      (0, "0 MiB"), (524_287, "0 MiB"), (524_288, "1 MiB"), (1535 * 1024, "1 MiB"), (2560 * 1024, "3 MiB"),
      (19 * 1051 * 1024, "20 MiB"), (12_345 << 20, "12345 MiB"),
    ] as [(Int64, String)])
  func roundsASizeHalfUp(_ bytes: Int64, _ text: String) {
    #expect(mebibytesText(bytes) == text)
  }

  @Test(arguments: [
    (0.1646, 0.3578, "0.2 × 0.4 km"), (5.25, 11.3, "5.3 × 11 km"), (9.94, 9.95, "9.9 × 10 km"),
    (10.5, 22.49, "11 × 22 km"),
  ])
  func writesTheGroundSizeAsADistance(_ width: Double, _ height: Double, _ text: String) {
    let offer = DownloadOffer.ready(widthKm: width, heightKm: height, mapTiles: 1937, elevationTiles: 212, minutes: 7)
    #expect(offer.line == "\(text), 1937 map tiles and 212 elevation tiles, about 7 min")
    #expect(offer.isReady)
  }

  @Test func saysWhyAnAreaCannotBeAdded() {
    #expect(DownloadOffer.zoomIn.line == "Zoom in to map zoom 11 or more to download an area")
    #expect(DownloadOffer.acrossMeridian.line == "Areas across the 180° meridian cannot be downloaded")
    #expect(DownloadOffer.added.line == "Added to the list below.")
    #expect([DownloadOffer.zoomIn, .acrossMeridian, .added].allSatisfy { !$0.isReady })
  }

  @Test(
    arguments: [
      (.complete(on: CivilDate(year: 2025, month: 3, day: 1), bytes: 20 << 20), "2025-03-01 · 20 MiB"),
      (.downloading(percent: 40), "Downloading 40 %"),
      (.waiting, "Waiting"),
      (.waitingForNetwork(percent: 0), "Incomplete (0 %) · waiting for network"),
      (.waitingForStorage(percent: 99), "Incomplete (99 %) · waiting for storage"),
      (.paused, "Paused · open Sunshine to continue"),
    ] as [(RegionStatus, String)])
  func saysEveryStatus(_ status: RegionStatus, _ text: String) {
    #expect(status.line == text)
  }
}
