// APPLE-3's continued-processing task (decision I9, design D5.7). The simulator refuses every task, so
// only an iPhone shows this file at work (G2); what it decides is in `ContinuedWork`.
import BackgroundTasks
import Foundation
import SunshinePlatform

public struct DeviceBackgroundWork: BackgroundWork {
  /// Each task has a name of its own below this one, which the `Info.plist` permits
  /// (`com.sunshine.app.download.*` in ios/project.yml): a name may be registered once only.
  private static let names = "com.sunshine.app.download."

  public init() {}

  public func begin(title: String, onStop: @escaping @MainActor () -> Void) -> (any BackgroundTask)? {
    let name = Self.names + UUID().uuidString
    let work = ContinuedWork(title: title, onStop: onStop)
    let isPermitted = BGTaskScheduler.shared.register(forTaskWithIdentifier: name, using: .main) { task in
      guard let task = task as? BGContinuedProcessingTask else { return task.setTaskCompleted(success: false) }
      // Called on a queue of the system's.
      task.expirationHandler = { @Sendable in work.stopped() }
      work.started(Self.running(task))
    }
    guard isPermitted else { return nil }
    let request = BGContinuedProcessingTaskRequest(identifier: name, title: title, subtitle: "Downloading")
    // Now or not at all: the app must know whether the work goes on when it leaves the front.
    request.strategy = .fail
    do {
      // iOS 27 has a call that answers later in its place; a refusal must be known here, and this one
      // works on both.
      try BGTaskScheduler.shared.submit(request)
    } catch {
      return nil
    }
    return work
  }

  private static func running(_ task: BGContinuedProcessingTask) -> ContinuedWork.Running {
    // `ContinuedWork` calls both on the main thread.
    nonisolated(unsafe) let task = task
    return ContinuedWork.Running(
      show: { title, shown in
        task.updateTitle(title, subtitle: shown.subtitle)
        task.progress.totalUnitCount = shown.total
        task.progress.completedUnitCount = shown.done
      },
      complete: { success in task.setTaskCompleted(success: success) })
  }
}
