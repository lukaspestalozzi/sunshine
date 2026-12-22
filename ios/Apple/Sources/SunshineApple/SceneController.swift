// The app in its scene (design D5.6): gives `AppHost`, which decides between a launch, a return and the
// app that still runs, what UIKit says of the scene (APPLE-3, VIEW-4; decided by spike S4). One for the
// process: the system may connect the scene more than once.
import Foundation
import SunshineApp
import SunshinePlatform
import UIKit

@MainActor public final class SceneController {
  private let makeRoot: @MainActor (AppGraph) -> UIViewController
  private var host: AppHost?

  /// `makeRoot`: the screen over the graph.
  public init(makeRoot: @escaping @MainActor (AppGraph) -> UIViewController) { self.makeRoot = makeRoot }

  /// `session`: carries what the system kept of the scene; nothing at a launch.
  public func begin(in window: UIWindow, session: UISceneSession) {
    let data = SceneActivity.data(of: session.stateRestorationActivity)
    theHost().connect(scene: session.persistentIdentifier, restoring: data) { [makeRoot] graph in
      window.rootViewController = makeRoot(graph)
      window.makeKeyAndVisible()
    }
  }

  /// Made when the first scene connects.
  private func theHost() -> AppHost {
    if let host { return host }
    let licences = Bundle.main.url(forResource: "licences", withExtension: "json").flatMap { try? Data(contentsOf: $0) }
    let host = AppHost(platform: .device(), licences: licences ?? Data())
    self.host = host
    _ = NotificationCenter.default.addObserver(
      forName: UIApplication.didReceiveMemoryWarningNotification, object: nil, queue: nil
    ) { [weak self] _ in
      onMain { [weak self] in self?.host?.memoryWarning() }
    }
    return host
  }

  public func disconnected() { host?.disconnected() }
  public func discarded(_ sessions: Set<UISceneSession>) {
    host?.discarded(scenes: sessions.map(\.persistentIdentifier))
  }
  public func enteredBackground() { host?.enteredBackground() }
  public func enteredForeground() { host?.enteredForeground() }
  public func restorationActivity() -> NSUserActivity? { host?.savedState().map { SceneActivity.make($0) } }
}
