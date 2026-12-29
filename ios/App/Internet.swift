import Foundation
import Network

/// Whether the iPhone has a network that leads to the internet (STATE-2).
@MainActor
final class Internet {
    /// Yes until the iPhone says otherwise, right after the start.
    private(set) var isThere = true
    /// Called at every change.
    var changed: () -> Void = {}

    private let monitor = NWPathMonitor()

    init() {
        #if TESTING
            // The tests' way to a phone without network.
            if ProcessInfo.processInfo.arguments.contains("--offline") {
                isThere = false
                return
            }
        #endif
        monitor.pathUpdateHandler = { [weak self] path in
            let isThere = path.status == .satisfied
            MainActor.assumeIsolated { self?.set(isThere) }
        }
        monitor.start(queue: .main)
    }

    func set(_ now: Bool) {
        if now == isThere { return }
        isThere = now
        changed()
    }
}
