import CoreLocation
import XCTest

@testable import Sunshine

/// What the app asks of the iPhone's location service, and what it makes of the answers.
@MainActor
final class LocatorTests: XCTestCase {
    /// Notes what the app asks for. The tests give the answers.
    private final class Service: CLLocationManager {
        var status = CLAuthorizationStatus.notDetermined
        var accuracy = CLAccuracyAuthorization.fullAccuracy
        var log: [String] = []

        override var authorizationStatus: CLAuthorizationStatus { status }
        override var accuracyAuthorization: CLAccuracyAuthorization { accuracy }
        override func requestWhenInUseAuthorization() { log.append("ask") }
        override func requestAlwaysAuthorization() { log.append("ask for always") }
        override func startUpdatingLocation() { log.append("start") }
        override func stopUpdatingLocation() { log.append("stop") }
    }

    private let service = Service()
    private lazy var locator: Locator = {
        let locator = Locator(service) { true }
        locator.changed = { [unowned self] in heard.append("changed") }
        locator.asked = { [unowned self] in heard.append($0) }
        locator.found = { [unowned self] in heard.append($0) }
        return locator
    }()
    private var heard: [String] = []

    private func answer(_ status: CLAuthorizationStatus, _ accuracy: CLAccuracyAuthorization = .fullAccuracy) {
        (service.status, service.accuracy) = (status, accuracy)
        locator.locationManagerDidChangeAuthorization(service)
    }

    /// E06-REQ-11, E06-REQ-13: the iPhone asks once, and the page hears the new access before the answer.
    func testTheQuestionForAccess() {
        XCTAssertEqual(locator.access, "missing")
        locator.ask()
        XCTAssertEqual(service.log, ["ask"])
        answer(.notDetermined)
        XCTAssertEqual(heard, ["changed"])
        answer(.denied)
        XCTAssertEqual(heard, ["changed", "changed", "refused"])
        locator.ask()
        XCTAssertEqual(heard.last, "refused before")
        XCTAssertFalse(service.log.dropFirst().contains("ask"))
        // The user changes it in the settings, without a question.
        answer(.authorizedWhenInUse)
        XCTAssertEqual(heard.last, "changed")
        XCTAssertEqual(locator.access, "precise")
        locator.ask()
        XCTAssertEqual(heard.last, "allowed")
    }

    /// E06-REQ-11, E06-REQ-16
    func testAnApproximateLocation() {
        locator.ask()
        answer(.authorizedWhenInUse, .reducedAccuracy)
        XCTAssertEqual(heard, ["changed", "allowed"])
        XCTAssertEqual(locator.access, "approximate")
    }

    /// E06-REQ-24, E06-REQ-22, E06-REQ-25
    func testPositionsComeOnlyWhileThePageWantsThemAndTheAppIsInFront() {
        XCTAssertEqual(locator.access, "missing")
        XCTAssertEqual(service.desiredAccuracy, kCLLocationAccuracyBest)
        XCTAssertFalse(service.pausesLocationUpdatesAutomatically)
        XCTAssertFalse(service.allowsBackgroundLocationUpdates)
        func last() -> String? { service.log.last }
        locator.give("watch")
        XCTAssertEqual(last(), "stop", "without access")
        answer(.authorizedWhenInUse)
        XCTAssertEqual(last(), "start", "with access")
        service.log = []
        locator.give("again")
        XCTAssertEqual(service.log, ["stop", "start"], "a new question")
        locator.isInFront = false
        XCTAssertEqual(last(), "stop", "in the background")
        locator.give("again")
        XCTAssertEqual(last(), "stop", "in the background")
        locator.isInFront = true
        XCTAssertEqual(last(), "start", "in front")
        locator.give("stop")
        XCTAssertEqual(last(), "stop", "under a page")
        locator.isInFront = false
        locator.isInFront = true
        XCTAssertEqual(last(), "stop", "still under a page")
    }

    /// E06-REQ-20, E06-REQ-21
    func testWhatThePageHearsOfAPosition() throws {
        func position(accuracy: Double, age: Double) -> CLLocation {
            CLLocation(
                coordinate: .init(latitude: 46.6456, longitude: 7.6543), altitude: 0, horizontalAccuracy: accuracy, verticalAccuracy: 1,
                timestamp: .now - age)
        }
        answer(.authorizedWhenInUse)
        heard = []
        locator.locationManager(service, didUpdateLocations: [position(accuracy: 5, age: 1)])
        XCTAssertEqual(heard, [], "The page doesn't want any")
        locator.give("watch")
        locator.locationManager(service, didUpdateLocations: [position(accuracy: -1, age: 1)])
        XCTAssertEqual(heard, [], "The iPhone doesn't know it")
        locator.locationManager(service, didUpdateLocations: [position(accuracy: 80, age: 9), position(accuracy: 5, age: 3)])
        XCTAssertEqual(heard.count, 1)
        let match = try XCTUnwrap(
            heard[0].wholeMatch(of: /\{ lat: 46\.6456, lon: 7\.6543, accuracyM: 5\.0, ageMs: (\d+)\.\d+, time: ([\d.e+]+) \}/))
        XCTAssertTrue((2900...4000).contains(Int(match.1)!), heard[0])
        // The iPhone gives the same one again when it is asked, and the page knows it by its time.
        let again = position(accuracy: 5, age: 0)
        for _ in 1...2 { locator.locationManager(service, didUpdateLocations: [again]) }
        func time(_ text: String) -> Substring? { text.firstMatch(of: /time: (.+) \}/)?.1 }
        XCTAssertEqual(time(heard[1]), time(heard[2]))
        XCTAssertNotEqual(time(heard[0]), time(heard[1]))
    }

    /// E06-REQ-14
    func testTheSwitchOfTheIPhone() async {
        let locator = Locator(service) { false }
        XCTAssertTrue(locator.isOn, "Until the iPhone has said it")
        var changes = 0
        locator.changed = { changes += 1 }
        await locator.look()
        XCTAssertFalse(locator.isOn)
        // The iPhone may say something of its own at the same time.
        XCTAssertGreaterThan(changes, 0)
    }

    /// E06-REQ-11: the text of APPLE-2, and nothing for the background.
    func testWhatTheAppDeclares() {
        let info = Bundle.main.infoDictionary!
        XCTAssertEqual(
            info["NSLocationWhenInUseUsageDescription"] as? String,
            "Sunshine shows where you are on the map and can move the map there.")
        XCTAssertNil(info["UIBackgroundModes"])
        XCTAssertNil(info["NSLocationAlwaysAndWhenInUseUsageDescription"])
    }

    /// E06-REQ-32, PRIVACY-3: also what 0.12.0 has kept.
    func testTheLastViewLiesOutsideTheBackup() throws {
        let kept = Kept.state.text
        defer { Kept.state.text = kept }
        let old = UserDefaults.standard
        old.set("the last view of 0.12.0", forKey: "state")
        Kept.moveStateOutOfBackups()
        XCTAssertEqual(Kept.state.text, "the last view of 0.12.0")
        XCTAssertNil(old.string(forKey: "state"))
        Kept.state.text = "the last view"
        // A start of this version finds nothing to move.
        Kept.moveStateOutOfBackups()
        XCTAssertEqual(Kept.state.text, "the last view")
        XCTAssertNil(old.string(forKey: "state"))
        let folder = Kept.stateFile.deletingLastPathComponent()
        XCTAssertEqual(try folder.resourceValues(forKeys: [.isExcludedFromBackupKey]).isExcludedFromBackup, true)
        Kept.state.text = nil
        XCTAssertNil(Kept.state.text)
    }
}
