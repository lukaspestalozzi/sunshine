// The app in its scene (design D5.6): builds the platform and the graph, begins with a launch or a
// return, and gives the system what it keeps of the scene (APPLE-3, VIEW-4; decided by spike S4).
import Foundation
import SunshineApp
import SunshinePlatform
import UIKit

@MainActor public final class SceneController {
  private let makeRoot: @MainActor (AppGraph) -> UIViewController
  private var graph: AppGraph?
  private var isInBackground = false
  /// What the system keeps of the scene: made when the app went to the background.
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
    _ = NotificationCenter.default.addObserver(
      forName: UIApplication.didReceiveMemoryWarningNotification, object: nil, queue: nil
    ) { [weak self] _ in
      onMain { [weak self] in self?.graph?.memoryWarning() }
    }
  }

  /// The return with the state that the data hold; nil when they do not decode.
  private func start<State: Decodable>(from data: Data, _ make: (State) -> Start) -> Start? {
    (try? JSONDecoder().decode(State.self, from: data)).map(make)
  }

  public func enteredBackground() {
    guard !isInBackground, let graph else { return }
    isInBackground = true
    kept = activity(of: graph.enteredBackground())
  }

  public func enteredForeground() {
    // The scene also comes to the front when it connects.
    guard isInBackground else { return }
    isInBackground = false
    kept = nil
    graph?.enteredForeground()
  }

  /// The system asks when the scene leaves the front, and may ask before it says so: the app then goes
  /// on, and only its state is read.
  public func restorationActivity() -> NSUserActivity? {
    if isInBackground { return kept }
    return graph.flatMap { activity(of: $0.savedState()) }
  }

  private func activity(of state: some Encodable) -> NSUserActivity? {
    (try? JSONEncoder().encode(state)).map { SceneActivity.make($0) }
  }
}
