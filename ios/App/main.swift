// Starts the app (design D5.6): the delegates of the application and of its one scene. In the
// delivered app the scene shows `AppGraph` over the real platform; in the harness app (HARNESS, set
// in ios/project.yml) it shows what the agent of the tests builds. This is the only file that knows
// both.
import SunshineApple
import SunshineUI
import SwiftUI
import UIKit

#if HARNESS
  import SunshineAgentApple
#endif

final class AppDelegate: UIResponder, UIApplicationDelegate {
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
    private let app = AgentController { app in UIHostingController(rootView: RootView(screen: app.graph.screen)) }
  #else
    private let app = SceneController { graph in UIHostingController(rootView: RootView(screen: graph.screen)) }
  #endif

  func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
    guard let scene = scene as? UIWindowScene else { return }
    let window = UIWindow(windowScene: scene)
    self.window = window
    app.begin(in: window, restoring: session.stateRestorationActivity)
  }

  func sceneDidEnterBackground(_ scene: UIScene) { app.enteredBackground() }
  func sceneWillEnterForeground(_ scene: UIScene) { app.enteredForeground() }
  func stateRestorationActivity(for scene: UIScene) -> NSUserActivity? { app.restorationActivity() }
}

UIApplicationMain(CommandLine.argc, CommandLine.unsafeArgv, nil, NSStringFromClass(AppDelegate.self))
