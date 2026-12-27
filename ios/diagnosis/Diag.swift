import UIKit

/// TEMPORARY: writes down what iOS tells the app at a start and at an end.
@MainActor
func diag(_ text: String) {
    let file = URL.documentsDirectory.appending(path: "diag.txt")
    let line = Data("\(Date().timeIntervalSince1970) pid \(ProcessInfo.processInfo.processIdentifier) \(text)\n".utf8)
    if let handle = try? FileHandle(forWritingTo: file) {
        handle.seekToEndOfFile()
        handle.write(line)
        try? handle.close()
    } else {
        try! line.write(to: file)
    }
}

@MainActor
func diagConnect(_ session: UISceneSession) {
    diag("connect session \(session.persistentIdentifier.prefix(8)) left \(Kept.left.text?.prefix(8) ?? "NONE") state \(Kept.state.text ?? "NONE")")
    for name in [UIScene.willEnterForegroundNotification, UIScene.didEnterBackgroundNotification, UIScene.didDisconnectNotification, UIApplication.willTerminateNotification] {
        NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { _ in
            MainActor.assumeIsolated { diag("\(name.rawValue) left \(Kept.left.text?.prefix(8) ?? "NONE")") }
        }
    }
}
