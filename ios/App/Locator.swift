import CoreLocation
import UIKit

/// Where the iPhone is, by its own service. Positions go to the page and nowhere else, neither into a file nor into the log
/// (PRIVACY-2). The words are those of `app/src/platform/shell.ts`.
@MainActor
final class Locator: NSObject, @preconcurrency CLLocationManagerDelegate {
    /// Called when the access or the iPhone's switch for the location is another one, perhaps.
    var changed: () -> Void = {}
    /// Gets how the question for access has ended.
    var asked: (String) -> Void = { _ in }
    /// Gets each position, as JavaScript.
    var found: (String) -> Void = { _ in }

    /// Whether the location is switched on for the iPhone as a whole.
    private(set) var isOn = true
    var isInFront = true {
        didSet { follow() }
    }
    private var isWanted = false
    private var isAsking = false
    private let manager: CLLocationManager
    private let servicesAreOn: @Sendable () -> Bool

    /// The tests put something else in the place of the iPhone's service.
    init(
        _ manager: CLLocationManager = CLLocationManager(),
        servicesAreOn: @escaping @Sendable () -> Bool = { CLLocationManager.locationServicesEnabled() }
    ) {
        self.manager = manager
        self.servicesAreOn = servicesAreOn
        super.init()
        manager.desiredAccuracy = kCLLocationAccuracyBest
        // Else the iPhone stops when it thinks that its user rests, and doesn't begin again by itself.
        manager.pausesLocationUpdatesAutomatically = false
        manager.delegate = self
    }

    var access: String {
        switch manager.authorizationStatus {
        case .authorizedWhenInUse, .authorizedAlways: manager.accuracyAuthorization == .fullAccuracy ? "precise" : "approximate"
        default: "missing"
        }
    }

    /// The iPhone asks only once. After that, only its settings change the answer.
    func ask() {
        guard manager.authorizationStatus == .notDetermined else {
            asked(access == "missing" ? "refused before" : "allowed")
            return
        }
        isAsking = true
        manager.requestWhenInUseAuthorization()
    }

    /// What the page sends about positions.
    func give(_ wish: String) {
        isWanted = wish != "stop"
        // An iPhone that lies still may be silent, but it answers a new question.
        if wish == "again" { manager.stopUpdatingLocation() }
        follow()
    }

    private func follow() {
        if isWanted && isInFront && access != "missing" {
            manager.startUpdatingLocation()
        } else {
            manager.stopUpdatingLocation()
        }
    }

    /// Looks at the switch again. The iPhone wants that away from the main thread.
    func look() async {
        let servicesAreOn = servicesAreOn
        isOn = await Task.detached { servicesAreOn() }.value
        changed()
    }

    /// Comes right after the start, too, and at every change of the switch.
    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        changed()
        follow()
        if isAsking && manager.authorizationStatus != .notDetermined {
            isAsking = false
            asked(access == "missing" ? "refused" : "allowed")
        }
        Task { await look() }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        // A position whose accuracy is below 0 is none.
        guard isWanted, let location = locations.last, location.horizontalAccuracy >= 0 else { return }
        let (place, ageMs) = (location.coordinate, max(0, -location.timestamp.timeIntervalSinceNow * 1000))
        let time = location.timestamp.timeIntervalSince1970 * 1000
        found(
            "{ lat: \(place.latitude), lon: \(place.longitude), accuracyM: \(location.horizontalAccuracy), "
                + "ageMs: \(ageMs), time: \(time) }")
    }
}
