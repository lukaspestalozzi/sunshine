import CoreLocation
import UIKit

/// S3's app: asks for access to the location while in use and says what it has.
@MainActor func makeRoot() -> UIViewController {
  let access = Access.shared
  AppLink.shared.start(hello: access.state) { command, _, reply in
    switch command {
    case "state":
      reply(access.state)
    case "ask":
      access.manager.requestWhenInUseAuthorization()
      reply([:])
    case "settings":
      // The app's own page in the Settings app.
      guard let url = URL(string: UIApplication.openSettingsURLString) else { return reply(["error": "no address"]) }
      reply([:])
      UIApplication.shared.open(url, options: [:], completionHandler: nil)
    default:
      reply(["error": "unknown command \(command)"])
    }
  }
  let screen = UIViewController()
  screen.view.backgroundColor = .white
  return screen
}

@MainActor final class Access: NSObject, CLLocationManagerDelegate {
  static let shared = Access()
  let manager = CLLocationManager()

  override init() {
    super.init()
    manager.delegate = self
  }

  /// `access`: 0 not determined, 1 restricted, 2 denied, 3 always, 4 while in use.
  /// `accuracy`: 0 full, 1 reduced.
  var state: Message {
    [
      "access": Int(manager.authorizationStatus.rawValue),
      "accuracy": Int(manager.accuracyAuthorization.rawValue),
    ]
  }

  nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    let access = Int(manager.authorizationStatus.rawValue)
    let accuracy = Int(manager.accuracyAuthorization.rawValue)
    DispatchQueue.main.async {
      AppLink.shared.event("access", ["access": access, "accuracy": accuracy])
    }
  }
}
