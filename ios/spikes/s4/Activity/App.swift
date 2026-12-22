import UIKit

/// S4's first app: a counter that lives in the scene's state restoration activity, as the app's
/// saved state will (design D5.6).
private let activityType = "com.sunshine.spike.activity.state"

@main final class AppDelegate: UIResponder, UIApplicationDelegate {
  func application(
    _ application: UIApplication, configurationForConnecting session: UISceneSession,
    options: UIScene.ConnectionOptions
  ) -> UISceneConfiguration {
    let configuration = UISceneConfiguration(name: nil, sessionRole: session.role)
    configuration.delegateClass = SceneDelegate.self
    return configuration
  }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?
  private var count = 0

  func scene(
    _ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions
  ) {
    guard let scene = scene as? UIWindowScene else { return }
    let window = UIWindow(windowScene: scene)
    window.rootViewController = UIViewController()
    window.rootViewController?.view.backgroundColor = .white
    window.makeKeyAndVisible()
    self.window = window
    let saved = session.stateRestorationActivity
    let discard = CommandLine.arguments.contains("--discard-restoration")
    if !discard { count = saved?.userInfo?["count"] as? Int ?? 0 }
    AppLink.shared.start(hello: [
      "count": count, "session": session.persistentIdentifier, "activity": saved != nil,
    ]) { [weak self] command, _, reply in
      self?.answer(command, session, reply)
    }
  }

  func stateRestorationActivity(for scene: UIScene) -> NSUserActivity? {
    let activity = NSUserActivity(activityType: activityType)
    activity.addUserInfoEntries(from: ["count": count])
    AppLink.shared.event("saved", ["count": count])
    return activity
  }

  private func answer(_ command: String, _ session: UISceneSession, _ reply: @escaping AppLink.Reply) {
    switch command {
    case "add":
      count += 1
      reply(["count": count])
    case "count":
      reply(["count": count])
    case "destroy":
      destroy(session, reply)
    default:
      reply(["error": "unknown command \(command)"])
    }
  }
}
