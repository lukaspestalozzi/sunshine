// The app in its scene (design D5.6): builds the platform and the graph, begins with a launch or a
// return, and gives the system what it keeps of the scene (APPLE-3, VIEW-4).
import SunshineApp
import SunshinePlatform
import UIKit

@MainActor public final class SceneController {
  private let makeRoot: @MainActor (AppGraph) -> UIViewController
  private var graph: AppGraph?
  /// What the system keeps: made when the app leaves the front, until it is back.
  private var kept: NSUserActivity?

  /// `makeRoot`: the screen over the graph.
  public init(makeRoot: @escaping @MainActor (AppGraph) -> UIViewController) { self.makeRoot = makeRoot }

  /// `activity`: what the system kept of the scene; nil at a launch.
  public func begin(in window: UIWindow, restoring activity: NSUserActivity?) {
    let licences = Bundle.main.url(forResource: "licences", withExtension: "json").flatMap { try? Data(contentsOf: $0) }
    let graph = AppGraph(platform: .device(), licences: licences ?? Data())
    self.graph = graph
    graph.start(SceneActivity.data(of: activity).flatMap { start(from: $0, Start.return) } ?? .launch)
    window.rootViewController = makeRoot(graph)
    window.makeKeyAndVisible()
  }

  /// The return with the state that the data hold; nil when they do not decode.
  private func start<State: Decodable>(from data: Data, _ make: (State) -> Start) -> Start? {
    (try? JSONDecoder().decode(State.self, from: data)).map(make)
  }

  public func enteredBackground() { _ = restorationActivity() }

  public func enteredForeground() {
    // The scene also comes to the front when it connects.
    guard kept != nil else { return }
    kept = nil
    graph?.enteredForeground()
  }

  /// The system asks when the scene leaves the front, before or after it says so.
  public func restorationActivity() -> NSUserActivity? {
    if kept == nil, let graph, let data = try? JSONEncoder().encode(graph.enteredBackground()) {
      kept = SceneActivity.make(data)
    }
    return kept
  }
}

/// The activity that carries the saved state; its type is in the `Info.plist` (ios/project.yml).
public enum SceneActivity {
  public static let type = "com.sunshine.app.state"
  private static let key = "state"

  public static func make(_ data: Data) -> NSUserActivity {
    let activity = NSUserActivity(activityType: type)
    activity.addUserInfoEntries(from: [key: data])
    return activity
  }

  public static func data(of activity: NSUserActivity?) -> Data? {
    guard let activity, activity.activityType == type else { return nil }
    return activity.userInfo?[key] as? Data
  }
}
