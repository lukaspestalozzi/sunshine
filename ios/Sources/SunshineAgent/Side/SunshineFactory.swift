import Foundation
import SunshinePlatform

extension AppFactory {
  /// Sunshine itself. Until the skeleton (package 04) is merged there is no `AppGraph`: an app with
  /// an empty map screen stands in, so that a scenario runs up to its first check. The merge puts
  /// `GraphApp`, a `HostedApp` over `AppGraph` and `Element`, in its place.
  public static var sunshine: AppFactory {
    AppFactory(
      name: "the app before its skeleton", make: { _, _ in NoApp() },
      seed: { _, seed in
        // What the missing app cannot show, it need not store.
        if case .lastView = seed { return true }
        return false
      })
  }
}

@MainActor
private final class NoApp: HostedApp {
  private let root = StubElement("map-screen", "page")
  var hostedRoots: [any HostedElement] { [root] }
  func hostedStart(restoring saved: Data?) {}
  func hostedEnteredBackground() -> Data { Data() }
  func hostedEnteredForeground() {}
  func hostedShutDown(_ done: @escaping @MainActor () -> Void) { done() }
}
