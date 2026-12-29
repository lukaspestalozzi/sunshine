import Foundation

/// Whether the iPhone's storage is low (APPLE-3). The iPhone doesn't tell of it, so the app looks itself.
@MainActor
final class Storage {
    private static let enoughBytes: Int64 = 500 << 20

    private(set) var isLow = false
    /// Called at every change.
    var changed: () -> Void = {}

    /// How many bytes are free, with those that the iPhone would make free. Nothing if it doesn't say so.
    private let free: @Sendable () -> Int64?

    init(free: @escaping @Sendable () -> Int64? = Storage.freeBytes) {
        self.free = free
    }

    /// Looks now and then for as long as somebody needs to know.
    func watch(every pause: Duration = .seconds(5), while isNeeded: @escaping () -> Bool) {
        Task {
            while true {
                if isNeeded() { await look() }
                try? await Task.sleep(for: pause)
            }
        }
    }

    func look() async {
        // The iPhone may have to add it up first.
        let bytes = await Task.detached { [free] in free() }.value
        guard let bytes, (bytes < Self.enoughBytes) != isLow else { return }
        isLow.toggle()
        changed()
    }

    private nonisolated static func freeBytes() -> Int64? {
        let values = try? URL.applicationSupportDirectory.resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey])
        return values?.volumeAvailableCapacityForImportantUsage
    }
}
