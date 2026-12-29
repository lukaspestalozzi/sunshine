import BackgroundTasks
import Foundation

/// What iOS gives an app to go on in the background, until the app or iOS ends it.
@MainActor
protocol BackgroundTask: AnyObject {
    /// Called when iOS or the user ends it.
    var ended: () -> Void { get set }

    func show(_ done: Int, of all: Int)

    func finish()
}

/// Who gives such tasks. The tests put something else in the place of iOS, because the simulator gives none.
@MainActor
protocol BackgroundScheduler: AnyObject {
    /// Asks for a task, which only an app in front may do. `begun` gets it as soon as there is room for it.
    func ask(begun: @escaping @MainActor (any BackgroundTask) -> Void)
}

/// Lets the download go on in the background for as long as iOS allows it (REG-5, APPLE-3). The download is always the one of
/// `Regions`: a task only keeps the app going.
@MainActor
final class Background {
    private let regions: Regions
    private let scheduler: any BackgroundScheduler
    private var isInFront = true
    private var hasAsked = false
    private var task: (any BackgroundTask)?
    /// How many tiles the task had to load at most.
    private var most = 0

    init(_ regions: Regions, _ scheduler: any BackgroundScheduler) {
        self.regions = regions
        self.scheduler = scheduler
    }

    /// The app is open. What had to wait goes on.
    func comeToFront() {
        isInFront = true
        hasAsked = task != nil
        regions.isPaused = false
        look()
    }

    /// Without a task, iOS suspends the app soon.
    func goToBackground() {
        isInFront = false
        if task == nil { regions.isPaused = true }
    }

    /// The regions have changed.
    func look() {
        guard let left = regions.left else { return }
        if left == 0 {
            hasAsked = false
            task?.finish()
            task = nil
        } else if let task {
            // Another region may have come meanwhile.
            most = max(most, left)
            task.show(most - left, of: most)
        } else if isInFront, !hasAsked {
            hasAsked = true
            scheduler.ask { [weak self] in self?.begin($0) }
        }
    }

    private func begin(_ task: any BackgroundTask) {
        self.task?.finish()
        self.task = task
        task.ended = { [weak self] in self?.end() }
        most = 0
        regions.isPaused = false
        look()
    }

    private func end() {
        task = nil
        if !isInFront { regions.isPaused = true }
    }
}

/// The tasks of iOS. It shows them with their progress, and the user can stop them.
@MainActor
final class SystemScheduler: BackgroundScheduler {
    func ask(begun: @escaping @MainActor (any BackgroundTask) -> Void) {
        // Apple's advice: iOS may never begin a second task of the same name.
        let name = "\(Bundle.main.bundleIdentifier!).download.\(Int(Date.now.timeIntervalSince1970 * 1000))"
        BGTaskScheduler.shared.register(forTaskWithIdentifier: name, using: .main) { task in
            nonisolated(unsafe) let task = task as! BGContinuedProcessingTask
            MainActor.assumeIsolated { begun(SystemTask(task)) }
        }
        // Where iOS refuses, the download goes on while the app is open.
        try? BGTaskScheduler.shared.submit(
            BGContinuedProcessingTaskRequest(identifier: name, title: SystemTask.title, subtitle: SystemTask.subtitle(0)))
    }
}

@MainActor
private final class SystemTask: BackgroundTask {
    static let title = "Downloading offline map"

    static func subtitle(_ percent: Int) -> String { "\(percent) %" }

    var ended: () -> Void = {}

    private let task: BGContinuedProcessingTask
    private var percent = 0

    init(_ task: BGContinuedProcessingTask) {
        self.task = task
        // iOS calls it on a thread of its own.
        task.expirationHandler = { @Sendable [weak self] in DispatchQueue.main.async { self?.end() } }
    }

    func show(_ done: Int, of all: Int) {
        task.progress.totalUnitCount = Int64(all)
        task.progress.completedUnitCount = Int64(done)
        let now = 100 * done / all
        if now == percent { return }
        percent = now
        task.updateTitle(Self.title, subtitle: Self.subtitle(now))
    }

    func finish() {
        task.setTaskCompleted(success: true)
    }

    private func end() {
        ended()
        task.setTaskCompleted(success: false)
    }
}
