// How the page `Offline maps` writes sizes, offers and the regions' names and statuses (REG-3, REG-6,
// KEEP-4).
import Observation
import SunshineCore
import SunshinePlatform
import SunshineState

/// `20 MiB`: whole MiB, rounded half up (KEEP-4).
func mebibytesText(_ bytes: Int64) -> String { "\((bytes + 512 * 1024) / (1024 * 1024)) MiB" }

/// `5.3` or `11`: one decimal below 10.0, as the distances of the search (FIND-4).
private func kilometresText(_ km: Double) -> String {
  let tenths = Int((km * 10 + 0.5).rounded(.down))
  return tenths < 100 ? "\(tenths / 10).\(tenths % 10)" : "\(Int((km + 0.5).rounded(.down)))"
}

extension DownloadOffer {
  /// The line under `Download visible area` (REG-3).
  var line: String {
    switch self {
    case .ready(let widthKm, let heightKm, let mapTiles, let elevationTiles, let minutes):
      "\(kilometresText(widthKm)) × \(kilometresText(heightKm)) km, \(mapTiles) map tiles and "
        + "\(elevationTiles) elevation tiles, about \(minutes) min"
    case .zoomIn: "Zoom in to map zoom 11 or more to download an area"
    case .acrossMeridian: "Areas across the 180° meridian cannot be downloaded"
    case .added: "Added to the list below."
    }
  }

  var isReady: Bool {
    if case .ready = self { true } else { false }
  }
}

extension RegionStatus {
  /// The status line of a region (REG-6).
  var line: String {
    switch self {
    case .complete(let date, let bytes): "\(date) · \(mebibytesText(bytes))"
    case .downloading(let percent): "Downloading \(percent) %"
    case .waiting: "Waiting"
    case .waitingForNetwork(let percent): "Incomplete (\(percent) %) · waiting for network"
    case .waitingForStorage(let percent): "Incomplete (\(percent) %) · waiting for storage"
    case .paused: "Paused · open Sunshine to continue"
    }
  }
}

extension AppState {
  /// A region's name: the centre of its area in the current format (REG-6).
  func name(of region: RegionProgress) -> String {
    coordinatesText(region.record.centre, format: settings.values.coordinates)
  }
}

/// Calls `show` now, and again after each change of what it read of an observable state. What is observed
/// holds `show` and `tasks`: `show` holds its model weakly.
@MainActor func follow(_ tasks: any Tasks, _ label: String, _ show: @escaping @MainActor () -> Void) {
  withObservationTracking(show) {
    // This comes just before the change.
    tasks.main(label) { follow(tasks, label, show) }
  }
}
