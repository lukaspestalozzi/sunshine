import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    /// One gate for the whole app (AD-4).
    static let gate = Gate(userAgent: Servers.userAgent)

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
        let window = UIWindow(windowScene: scene)
        window.rootViewController = PageScreen(gate: AppDelegate.gate)
        window.makeKeyAndVisible()
        self.window = window
    }
}
