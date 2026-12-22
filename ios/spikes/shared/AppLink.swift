import UIKit

/// The app's end of the link: every command of the driver runs on the main thread and is answered
/// once through `reply`.
@MainActor final class AppLink {
  typealias Reply = (Message) -> Void
  typealias Handler = @MainActor (_ command: String, _ message: Message, _ reply: @escaping Reply) -> Void

  static let shared = AppLink()
  private var link: Link?
  private var waiting: [Message] = []

  /// Connects and says hello; `hello` adds to the first message what the app knows at its start.
  func start(hello: Message = [:], handler: @escaping Handler) {
    var first = hello
    first["hello"] = "app"
    first["bundle"] = Bundle.main.bundleIdentifier ?? ""
    first["pid"] = Int(ProcessInfo.processInfo.processIdentifier)
    let greeting = first
    Thread.detachNewThread {
      guard let link = Link.toDriver(seconds: 60) else { return }
      var greeting = greeting
      greeting["connect_ms"] = link.connectMs
      link.post(greeting)
      DispatchQueue.main.async { AppLink.shared.opened(link) }
      while let message = link.next() {
        DispatchQueue.main.async {
          handler(message["do"] as? String ?? "", message) { answer in
            var answer = answer
            answer["id"] = message["id"]
            link.post(answer)
          }
        }
      }
    }
  }

  private func opened(_ link: Link) {
    self.link = link
    for message in waiting { link.post(message) }
    waiting = []
  }

  /// Tells the driver something it did not ask for.
  func event(_ name: String, _ message: Message = [:]) {
    var message = message
    message["event"] = name
    if let link { link.post(message) } else { waiting.append(message) }
  }
}

/// A rectangle as `[x, y, width, height]`, without the infinities that JSON cannot hold.
func numbers(_ rect: CGRect) -> [Double] {
  [rect.minX, rect.minY, rect.width, rect.height].map { $0.isFinite ? Double($0) : -1 }
}
