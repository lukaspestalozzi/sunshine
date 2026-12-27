import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    /// The default of `Browsed tiles limit` for each server (CFG-1).
    private static let browsedTilesBytes: Int64 = 512 << 20

    /// How the app introduces itself (NETW-2).
    private static var userAgent: String {
        let bundle = Bundle.main
        let version = bundle.object(forInfoDictionaryKey: "CFBundleShortVersionString") as! String
        return "Sunshine/\(version) (iOS; \(bundle.bundleIdentifier!))"
    }

    let internet = Internet()
    /// In the folder that the iPhone never clears by itself (KEEP-1).
    private(set) lazy var gates = newGates(in: .applicationSupportDirectory.appending(path: "tiles"))

    /// The one gate to each server (AD-4), with its tiles in a folder.
    func newGates(in folder: URL) -> [Server: Gate] {
        var gates: [Server: Gate] = [:]
        for server in Server.allCases {
            let store = TileStore(folder.appending(path: "\(server.rawValue).db"), limitBytes: Self.browsedTilesBytes)
            gates[server] = Gate(userAgent: Self.userAgent, server: server, store: store) { [internet] in internet.isThere }
        }
        return gates
    }

    #if TESTING
        func application(
            _ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?
        ) -> Bool {
            // The tests' way to a fresh install.
            if ProcessInfo.processInfo.arguments.contains("--fresh") {
                try? FileManager.default.removeItem(at: .applicationSupportDirectory.appending(path: "tiles"))
                for kept in Kept.allCases { kept.text = nil }
            }
            return true
        }
    #endif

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
        let screen = PageScreen(gates: app.gates, internet: app.internet)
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
    }

    func sceneWillEnterForeground(_ scene: UIScene) {
        Kept.left.text = nil
    }
}
