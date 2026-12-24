// Starts the app (design D5.6): the delegates of the application and of its one scene. In the
// delivered app the scene shows `AppGraph` over the real platform; in the harness app (HARNESS, set
// in ios/project.yml) it shows what the agent of the tests builds. This is the only file that knows
// both.
import SunshineApple
import SunshineUI
import UIKit

#if HARNESS
  import SunshineAgentApple
#endif

final class AppDelegate: UIResponder, UIApplicationDelegate {
  #if !HARNESS
    /// One for the process, whichever scene shows it.
    let app = SceneController { graph in RootController(screen: graph.screen) }

    func application(_ application: UIApplication, didDiscardSceneSessions sessions: Set<UISceneSession>) {
      app.discarded(sessions)
    }
  #endif

  func application(
    _ application: UIApplication, configurationForConnecting session: UISceneSession,
    options: UIScene.ConnectionOptions
  ) -> UISceneConfiguration {
    let configuration = UISceneConfiguration(name: "Default", sessionRole: session.role)
    configuration.delegateClass = SceneDelegate.self
    return configuration
  }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?
  #if HARNESS
    private let app: AgentController? = AgentController { app in RootController(screen: app.graph.screen) }
  #else
    private var app: SceneController? { (UIApplication.shared.delegate as? AppDelegate)?.app }
  #endif

  func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
    guard let scene = scene as? UIWindowScene else { return }
    let window = UIWindow(windowScene: scene)
    self.window = window
    #if HARNESS
      app?.begin(in: window, restoring: session.stateRestorationActivity)
    #else
      app?.begin(in: window, session: session)
    #endif
  }

  /// The buttons of an iPad's window stand in the system's bar and not over the search pill (VIEW-11).
  func preferredWindowingControlStyle(for windowScene: UIWindowScene) -> UIWindowScene.WindowingControlStyle {
    .minimal
  }

  func sceneDidEnterBackground(_ scene: UIScene) { app?.enteredBackground() }
  func sceneWillEnterForeground(_ scene: UIScene) { app?.enteredForeground() }
  func stateRestorationActivity(for scene: UIScene) -> NSUserActivity? { app?.restorationActivity() }

  #if !HARNESS
    /// The views go with the scene; the app stays (VIEW-4).
    func sceneDidDisconnect(_ scene: UIScene) {
      app?.disconnected()
      window?.rootViewController = nil
      window = nil
    }
  #endif
}

UIApplicationMain(CommandLine.argc, CommandLine.unsafeArgv, nil, NSStringFromClass(AppDelegate.self))
