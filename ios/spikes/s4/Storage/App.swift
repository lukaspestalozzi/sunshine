import Combine
import SwiftUI
import UIKit

/// S4's second app: the same counter in SwiftUI's `@SceneStorage`.
@main struct StorageApp: App {
  var body: some Scene {
    WindowGroup { Counter() }
  }
}

/// Between the link and the view, which alone can reach its scene storage.
@MainActor final class Bus {
  static let shared = Bus()
  let adds = PassthroughSubject<Void, Never>()
  var count = 0
  var started = false
}

struct Counter: View {
  @SceneStorage("count") private var count = 0

  var body: some View {
    Text("count \(count)")
      .onReceive(Bus.shared.adds) { count += 1 }
      .onChange(of: count) { _, new in Bus.shared.count = new }
      .onAppear {
        if CommandLine.arguments.contains("--discard-restoration") { count = 0 }
        Bus.shared.count = count
        start()
      }
  }

  private func start() {
    if Bus.shared.started { return }
    Bus.shared.started = true
    let session = UIApplication.shared.connectedScenes.first?.session
    AppLink.shared.start(hello: ["count": count, "session": session?.persistentIdentifier ?? ""]) {
      command, _, reply in
      switch command {
      case "add":
        Bus.shared.adds.send()
        // The view takes the new value in its next update.
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { reply(["count": Bus.shared.count]) }
      case "count":
        reply(["count": Bus.shared.count])
      case "destroy":
        guard let session = UIApplication.shared.connectedScenes.first?.session else {
          return reply(["error": "no scene"])
        }
        destroy(session, reply)
      default:
        reply(["error": "unknown command \(command)"])
      }
    }
  }
}
