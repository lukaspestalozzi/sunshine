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
func diagConnect(_ session: UISceneSession, _ options: UIScene.ConnectionOptions) {
    let activity = session.stateRestorationActivity.map { $0.activityType } ?? "NONE"
    let state = UserDefaults.standard.string(forKey: "state") ?? "NONE"
    diag("connect activity \(activity) session \(session.persistentIdentifier.prefix(8)) sessions \(UIApplication.shared.openSessions.count) left \(UserDefaults.standard.string(forKey: "diagLeft")?.prefix(8) ?? "NONE") state \(state)")
    UserDefaults.standard.removeObject(forKey: "diagLeft")
    let id = session.persistentIdentifier
    let center = NotificationCenter.default
    for name in [UIScene.willDeactivateNotification, UIScene.didEnterBackgroundNotification, UIScene.didDisconnectNotification, UIApplication.willTerminateNotification] {
        center.addObserver(forName: name, object: nil, queue: .main) { _ in
            MainActor.assumeIsolated {
                if name == UIScene.didEnterBackgroundNotification { UserDefaults.standard.set(id, forKey: "diagLeft") }
                diag(name.rawValue)
            }
        }
    }
}
