// The app's side of a continued-processing task (APPLE-3), up to the system's call.
import SunshineApple
import SunshinePlatform
import XCTest

final class ContinuedWorkTests: XCTestCase {
  /// What the system was told, and how often the app was stopped.
  @MainActor private final class System {
    var said: [String] = []
    var stops = 0

    var task: ContinuedWork.Running {
      ContinuedWork.Running(
        show: { title, shown in self.said.append("\(title): \(shown.subtitle), \(shown.done) of \(shown.total)") },
        complete: { success in self.said.append(success ? "succeeded" : "failed") })
    }
    func work() -> ContinuedWork { ContinuedWork(title: "Region", onStop: { self.stops += 1 }) }
  }

  /// Lets everything run that was posted to the main thread.
  @MainActor private func turn() {
    let turned = expectation(description: "a turn of the main thread")
    DispatchQueue.main.async { turned.fulfill() }
    wait(for: [turned], timeout: 10)
  }

  @MainActor func testWhatWasReportedBeforeTheStartIsShownAtIt() {
    let system = System()
    let work = system.work()
    work.report(subtitle: "1 %", done: 1, total: 100)
    work.report(subtitle: "2 %", done: 2, total: 100)
    work.started(system.task)
    turn()
    work.report(subtitle: "3 %", done: 3, total: 100)
    work.report(subtitle: "3 %", done: 3, total: 100)
    work.end(success: true)
    work.end(success: false)
    work.report(subtitle: "4 %", done: 4, total: 100)
    work.stopped()
    turn()
    XCTAssertEqual(system.said, ["Region: 2 %, 2 of 100", "Region: 3 %, 3 of 100", "succeeded"])
    XCTAssertEqual(system.stops, 0)
  }

  @MainActor func testTheAppHearsOfTheSystemsStopOnce() {
    let system = System()
    let work = system.work()
    work.started(system.task)
    work.stopped()
    work.stopped()
    XCTAssertEqual(system.stops, 0, "the app was called inside the system's call")
    turn()
    work.end(success: true)
    turn()
    XCTAssertEqual(system.stops, 1)
    XCTAssertEqual(system.said, ["failed"])
  }

  @MainActor func testAWorkThatEndedBeforeTheStartIsCompletedAtIt() {
    let system = System()
    let work = system.work()
    work.end(success: true)
    work.started(system.task)
    turn()
    XCTAssertEqual(system.said, ["succeeded"])
  }

  @MainActor func testTheAppIsNotStoppedAfterItsOwnEnd() {
    let system = System()
    let work = system.work()
    work.started(system.task)
    work.stopped()
    work.end(success: true)
    turn()
    XCTAssertEqual(system.stops, 0)
    XCTAssertEqual(system.said, ["failed"])
  }
}
