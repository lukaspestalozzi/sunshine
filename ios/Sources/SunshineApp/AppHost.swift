// The one app of the process, whatever the system does with its scene (APPLE-3, VIEW-4, design D5.6).
import Foundation
import SunshinePlatform
import SunshineState

/// Holds the only `AppGraph`: only one may own the databases, the background task and the location.
///
/// The system may disconnect the scene of an app in the background, to save memory, and let the process
/// live, for example for a download. The graph lives on then, and the next connection of the same scene
/// shows it again as it is: nothing is lost (VIEW-4). When the user has closed the app, the system
/// discards the scene, and a new one is a launch: the old graph ends before the next one is built, over
/// the same platform.
@MainActor public final class AppHost {
  private let platform: Platform
  private let licences: Data
  private var graph: AppGraph?
  /// The scene, by the name that the system gives it.
  private var scene: String?
  private var isConnected = false
  private var isInBackground = false
  /// What the system keeps of the scene: made when the app went to the background.
  private var kept: Data?
  /// The databases of the last graph are still being closed.
  private var isEnding = false
  /// The next graph, once they are.
  private var next: (@MainActor () -> Void)?

  public init(platform: Platform, licences: Data = Data()) {
    self.platform = platform
    self.licences = licences
  }

  /// A scene connects. `data`: what the system kept of it, nil at a launch. `show` puts the graph on the
  /// scene's screen: at once, or as soon as the last graph has ended.
  public func connect(scene name: String, restoring data: Data?, _ show: @escaping @MainActor (AppGraph) -> Void) {
    isConnected = true
    next = nil
    if let graph, scene == name { return show(graph) }
    scene = name
    // The scene also comes to the front when it connects.
    isInBackground = false
    kept = nil
    end()
    let begin: @MainActor () -> Void = { [weak self] in
      guard let self else { return }
      let graph = AppGraph(platform: platform, licences: licences)
      self.graph = graph
      graph.start(data.flatMap { try? JSONDecoder().decode(SavedState.self, from: $0) }.map(Start.return) ?? .launch)
      show(graph)
      // It went to the background while the last graph ended.
      if isInBackground { kept = Self.data(of: graph.enteredBackground()) }
    }
    if isEnding { next = begin } else { begin() }
  }

  /// The system has taken the scene away. Nothing shows the app now, so it is in the background.
  public func disconnected() {
    isConnected = false
    enteredBackground()
  }

  /// The system has discarded these scenes: the user has closed the app. It also tells of the scenes of
  /// earlier processes, after the new one has connected.
  public func discarded(scenes: [String]) {
    guard !isConnected, let scene, scenes.contains(scene) else { return }
    self.scene = nil
    kept = nil
    end()
  }

  public func enteredBackground() {
    guard !isInBackground else { return }
    isInBackground = true
    kept = graph.flatMap { Self.data(of: $0.enteredBackground()) }
  }

  public func enteredForeground() {
    guard isInBackground else { return }
    isInBackground = false
    kept = nil
    graph?.enteredForeground()
  }

  /// What the system keeps of the scene. It asks when the scene leaves the front, and may ask before it
  /// says so: the app then goes on, and only its state is read.
  public func savedState() -> Data? {
    isInBackground ? kept : graph.flatMap { Self.data(of: $0.savedState()) }
  }

  public func memoryWarning() { graph?.memoryWarning() }

  private func end() {
    guard let graph else { return }
    self.graph = nil
    isEnding = true
    graph.shutDown { [weak self] in
      guard let self else { return }
      isEnding = false
      let begin = next
      next = nil
      begin?()
    }
  }

  private static func data(of state: SavedState) -> Data? { try? JSONEncoder().encode(state) }
}
