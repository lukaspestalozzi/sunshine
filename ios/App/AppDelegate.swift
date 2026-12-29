import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    let internet = Internet()
    /// In the folder that the iPhone never clears by itself (KEEP-1).
    private(set) lazy var services = Services(in: .applicationSupportDirectory, internet: internet, scheduler: SystemScheduler())

    func application(
        _ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?
    ) -> Bool {
        #if TESTING
            // The tests' way to a fresh install.
            if ProcessInfo.processInfo.arguments.contains("--fresh") {
                for folder in ["tiles", "searches", "regions"] {
                    try? FileManager.default.removeItem(at: .applicationSupportDirectory.appending(path: folder))
                }
                for kept in Kept.allCases { kept.text = nil }
            }
        #endif
        Kept.moveStateOutOfBackups()
        return true
    }

    func applicationWillTerminate(_ application: UIApplication) {
        Kept.left.text = nil
    }

    func application(
        _ application: UIApplication,
        configurationForConnecting session: UISceneSession,
        options: UIScene.ConnectionOptions
    ) -> UISceneConfiguration {
        let configuration = UISceneConfiguration(name: nil, sessionRole: session.role)
        configuration.delegateClass = SceneDelegate.self
        return configuration
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let app = UIApplication.shared.delegate as! AppDelegate
        let screen = PageScreen(app.services, internet: app.internet)
        let window = UIWindow(windowScene: scene)
        window.rootViewController = screen
        window.makeKeyAndVisible()
        self.window = window
        screen.open(isLaunch: Kept.left.text != session.persistentIdentifier)
    }

    // An app that iOS ends in the background doesn't hear of it, and finds its session again (VIEW-4). When the user closes
    // the app, it hears of it, or the session is a new one (APPLE-3). `stateRestorationActivity` would be meant for this,
    // but iOS 26.5 gives nothing back any more once the user has closed the app from the open apps.
    func sceneDidEnterBackground(_ scene: UIScene) {
        Kept.left.text = scene.session.persistentIdentifier
        (window?.rootViewController as? PageScreen)?.goAway()
    }

    func sceneWillEnterForeground(_ scene: UIScene) {
        Kept.left.text = nil
        (window?.rootViewController as? PageScreen)?.comeBack()
    }
}
