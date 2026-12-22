// Core Location behind the seam (APPLE-2, design D5.7): access while in use only, no heading.
import CoreLocation
import SunshineCore
import SunshinePlatform

final class DeviceLocation: LocationSystem {
  private let centre: LocationCentre

  @MainActor init() { centre = LocationCentre(CLLocationManager()) }

  var servicesEnabled: Bool { centre.device.with { $0.servicesEnabled } }
  var access: LocationAccess { centre.device.with { $0.access } }
  func requestWhenInUse() { MainActor.assumeIsolated { centre.manager.requestWhenInUseAuthorization() } }
  func onAccessChange(_ f: @escaping @MainActor () -> Void) { MainActor.assumeIsolated { centre.accessChanged = f } }
  func start(bestAccuracy: Bool, _ f: @escaping @MainActor (Position) -> Void) {
    MainActor.assumeIsolated {
      centre.manager.desiredAccuracy = bestAccuracy ? kCLLocationAccuracyBest : kCLLocationAccuracyHundredMeters
      centre.positionCame = f
      centre.manager.startUpdatingLocation()
    }
  }
  func stop() {
    MainActor.assumeIsolated {
      centre.manager.stopUpdatingLocation()
      centre.positionCame = nil
    }
  }
}

/// The one location manager and what it says; both live on the main thread.
@MainActor private final class LocationCentre: NSObject, CLLocationManagerDelegate {
  struct Device: Sendable, Equatable {
    var servicesEnabled = true
    var access = LocationAccess.notDetermined
  }
  let manager: CLLocationManager
  nonisolated let device = Guarded(Device())
  var accessChanged: @MainActor () -> Void = {}
  var positionCame: (@MainActor (Position) -> Void)?

  init(_ manager: CLLocationManager) {
    self.manager = manager
    super.init()
    manager.delegate = self
    read()
  }

  private func read() {
    let access: LocationAccess =
      switch manager.authorizationStatus {
      case .notDetermined: .notDetermined
      case .authorizedWhenInUse, .authorizedAlways: .whenInUse(precise: manager.accuracyAuthorization == .fullAccuracy)
      default: .denied
      }
    let now = Device(servicesEnabled: CLLocationManager.locationServicesEnabled(), access: access)
    let before = device.with { device -> Device in
      defer { device = now }
      return device
    }
    if before != now { accessChanged() }
  }

  nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    onMain { self.read() }
  }

  nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    let positions = locations.filter { $0.horizontalAccuracy >= 0 }.map { one in
      Position(
        place: LatLon(lat: one.coordinate.latitude, lon: one.coordinate.longitude), accuracy: one.horizontalAccuracy,
        takenAt: Instant(ms: Int64((one.timestamp.timeIntervalSince1970 * 1000).rounded())))
    }
    onMain { for position in positions { self.positionCame?(position) } }
  }

  /// A place that is not known yet: the manager goes on by itself.
  nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: any Error) {}
}
