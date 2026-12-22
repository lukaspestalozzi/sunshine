import Loop
import UIKit

/// S6's app: runs the reference loop on a thread of its own and tells the driver every result.
@MainActor func makeRoot() -> UIViewController {
  AppLink.shared.start { command, message, reply in
    guard command == "measure" else { return reply(["error": "unknown command \(command)"]) }
    let folder = message["folder"] as? String ?? ""
    let runs = Int(number(message, "runs", 10))
    // The pinned tiles are read from the Mac's own disk, which a simulator's process can do.
    guard FileManager.default.fileExists(atPath: folder) else { return reply(["error": "no folder \(folder)"]) }
    let thread = Thread {
      measure(folder: folder, runs: runs) { line in
        // The line goes through JSON, so that nothing but text leaves this thread.
        let text = (try? JSONSerialization.data(withJSONObject: line)).map { String(decoding: $0, as: UTF8.self) }
        DispatchQueue.main.async { AppLink.shared.event("measured", ["line": text ?? ""]) }
      }
      DispatchQueue.main.async { AppLink.shared.event("done") }
    }
    thread.qualityOfService = .userInitiated
    thread.stackSize = 4 << 20
    thread.start()
    reply([:])
  }
  let screen = UIViewController()
  screen.view.backgroundColor = .white
  return screen
}
