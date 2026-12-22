import Dispatch
import Foundation
import SunshineCore
import SunshinePlatform
import Synchronization
import Testing

/// The threads that the app and the harness share (design D5.1, D5.3): what runs when, and that
/// "busy" is never wrong.
@MainActor
struct ThreadTasksTests {
  /// A door that a job stands behind until the test opens it.
  private final class Door: Sendable {
    private let semaphore = DispatchSemaphore(value: 0)
    func open(_ times: Int = 1) { for _ in 0..<times { semaphore.signal() } }
    func pass() { semaphore.wait() }
  }

  private final class Log: Sendable {
    private let entries = Mutex<[String]>([])
    func add(_ entry: String) { entries.withLock { $0.append(entry) } }
    var all: [String] { entries.withLock { $0 } }
  }

  private static func quiet(_ tasks: ThreadTasks) async {
    while tasks.busyCount > 0 {
      await withCheckedContinuation { done in tasks.whenQuiet { done.resume() } }
    }
  }

  private static func until(_ what: String, _ condition: @MainActor () -> Bool) async {
    for _ in 0..<5000 {
      if condition() { return }
      try? await Task.sleep(for: .milliseconds(1))
    }
    Issue.record("not within 5 s: \(what)")
  }

  // MARK: Results and counting

  @Test func leavesACoreToTheMainThread() {
    #expect(ThreadTasks(cores: 6).computeThreads == 5)
    #expect(ThreadTasks(cores: 2).computeThreads == 1)
    #expect(ThreadTasks(cores: 1).computeThreads == 1)
  }

  @Test func computesBesideTheMainThreadAndAnswersOnIt() async {
    let tasks = ThreadTasks(cores: 3)
    let done = Door()
    var result: Int?
    _ = tasks.compute(
      "sum", .selected,
      { _ in
        done.open()
        return 55
      },
      then: {
        MainActor.preconditionIsolated()
        result = $0
      })
    done.pass()  // The main thread stands here, so the work ran on another one.
    #expect(result == nil, "never inside the call")
    #expect(tasks.busyCount == 1 && tasks.busyLabels == ["sum"])
    await Self.quiet(tasks)
    #expect(result == 55)
  }

  @Test func isBusyUntilThenHasReturnedAndWithWhatThenStarts() async {
    let tasks = ThreadTasks(cores: 3)
    var steps: [String] = []
    let afterParse: @MainActor @Sendable (Int) -> Void = { _ in
      steps.append("parse, busy \(tasks.busyCount)")
      tasks.main("show") { steps.append("show, busy \(tasks.busyCount)") }
    }
    let afterRead: @MainActor @Sendable (Int) -> Void = { _ in
      steps.append("read, busy \(tasks.busyCount)")
      _ = tasks.compute("parse", .selected, { _ in 2 }, then: afterParse)
    }
    tasks.io("read", { 1 }, then: afterRead)
    var quiet = false
    tasks.whenQuiet {
      quiet = true
      #expect(steps.count == 3, "quiet came after \(steps)")
    }
    await Self.until("quiet") { quiet }
    #expect(steps == ["read, busy 1", "parse, busy 1", "show, busy 1"])
  }

  @Test func mainRunsAtTheNextTurn() async {
    let tasks = ThreadTasks(cores: 3)
    var order: [String] = []
    tasks.main("a") { order.append("a") }
    tasks.main("b") { order.append("b") }
    order.append("now")
    await Self.quiet(tasks)
    #expect(order == ["now", "a", "b"])
  }

  @Test func countsTokensAndNamesWhatIsBusy() async {
    let tasks = ThreadTasks(cores: 3)
    let one = tasks.busy("decode")
    let two = tasks.busy("decode")
    let three = tasks.busy("layout")
    #expect(tasks.busyCount == 3)
    #expect(tasks.busyLabels == ["decode ×2", "layout"])
    one.end()
    one.end()
    three.end()
    #expect(tasks.busyLabels == ["decode"])
    two.end()
    #expect(tasks.busyCount == 0 && tasks.busyLabels.isEmpty)
    var called = 0
    tasks.whenQuiet { called += 1 }
    #expect(called == 0)
    await Self.until("whenQuiet of quiet tasks") { called == 1 }
  }

  // MARK: Lanes

  @Test func runsAsManyComputationsAsThereArePlacesAndHalfOfThemInTheBackground() async {
    let tasks = ThreadTasks(cores: 5)
    let running = Mutex((now: 0, most: 0))
    let measure: @Sendable (CancelFlag) -> Void = { _ in
      running.withLock {
        $0.now += 1
        $0.most = max($0.most, $0.now)
      }
      Thread.sleep(forTimeInterval: 0.01)
      running.withLock { $0.now -= 1 }
    }
    for _ in 0..<12 { _ = tasks.compute("day", .background, measure, then: { _ in }) }
    await Self.quiet(tasks)
    #expect(running.withLock { $0.most } == 2)
    for _ in 0..<12 { _ = tasks.compute("view", .selected, measure, then: { _ in }) }
    await Self.quiet(tasks)
    #expect(running.withLock { $0.most } == 4)
  }

  @Test func theSelectedLaneGoesFirstAndEachLaneKeepsItsOrder() async {
    let tasks = ThreadTasks(cores: 2)
    let door = Door()
    let log = Log()
    _ = tasks.compute("door", .selected, { _ in door.pass() }, then: { _ in })
    for n in 1...3 { _ = tasks.compute("day", .background, { _ in log.add("day \(n)") }, then: { _ in }) }
    for n in 1...3 { _ = tasks.compute("view", .selected, { _ in log.add("view \(n)") }, then: { _ in }) }
    door.open()
    await Self.quiet(tasks)
    #expect(log.all == ["view 1", "view 2", "view 3", "day 1", "day 2", "day 3"])
  }

  // MARK: Cancelling

  @Test func aJobCancelledBeforeItsStartNeverRuns() async {
    let tasks = ThreadTasks(cores: 2)
    let door = Door()
    _ = tasks.compute("door", .selected, { _ in door.pass() }, then: { _ in })
    let cancel = tasks.compute(
      "dropped", .selected, { _ in Issue.record("it ran") }, then: { _ in Issue.record("it answered") })
    #expect(tasks.busyCount == 2)
    cancel.cancel()
    #expect(tasks.busyLabels == ["door"])
    door.open()
    await Self.quiet(tasks)
  }

  @Test func aRunningJobSeesItsFlagAndDoesNotAnswer() async {
    let tasks = ThreadTasks(cores: 2)
    let started = Door()
    let saw = Log()
    let cancel = tasks.compute(
      "long", .selected,
      { flag in
        started.open()
        while !flag.isCancelled { Thread.sleep(forTimeInterval: 0.001) }
        saw.add("cancelled")
      }, then: { _ in Issue.record("it answered") })
    started.pass()
    cancel.cancel()
    #expect(tasks.busyCount == 1, "it is busy until it returns")
    await Self.quiet(tasks)
    #expect(saw.all == ["cancelled"])
  }

  @Test func aCancelAfterTheEndOfTheWorkStillStopsTheAnswer() async {
    let tasks = ThreadTasks(cores: 2)
    let done = Door()
    let cancel = tasks.compute("short", .selected, { _ in done.open() }, then: { _ in Issue.record("it answered") })
    done.pass()  // The result now waits for the main thread, which is here.
    cancel.cancel()
    await Self.quiet(tasks)
  }

  @Test func aKeptCancelKeepsNothingOfTheJob() async {
    final class Model: Sendable {}
    let tasks = ThreadTasks(cores: 2)
    var model: Model? = Model()
    weak let seen = model
    let cancel = tasks.compute("work", .selected, { _ in 1 }, then: { [model] _ in _ = model })
    model = nil
    await Self.quiet(tasks)
    await Self.until("the job to be released") { seen == nil }
    cancel.cancel()
  }

  // MARK: I/O

  @Test func aDatabaseRunsItsJobsOneByOneInOrder() async throws {
    let storage = FakeStorage()
    defer { storage.cleanUp() }
    let tasks = ThreadTasks(cores: 3)
    let database = try storage.database("order.sqlite")
    try database.execute("CREATE TABLE t (n INTEGER)")
    for n in 0..<50 {
      tasks.io("write", database, { _ = try? $0.run("INSERT INTO t VALUES (?)", [.integer(Int64(n))]) }, then: { _ in })
    }
    var read: [Int64] = []
    let rows: @Sendable (SQLiteDatabase) -> [Int64] = { database in
      (try? database.query("SELECT n FROM t ORDER BY rowid") { $0[0].integer ?? -1 }) ?? []
    }
    tasks.io("read", database, rows, then: { read = $0 })
    await Self.quiet(tasks)
    #expect(read == Array(0..<50))
  }

  @Test func filesAndDatabasesDoNotWaitForEachOther() async throws {
    let storage = FakeStorage()
    defer { storage.cleanUp() }
    let tasks = ThreadTasks(cores: 2)
    let places = try storage.database("places.sqlite")
    let tiles = try storage.database("tiles.sqlite")
    let door = Door()
    var answers = 0
    // One job per database, two for files and one computation: all five run at once.
    tasks.io("places", places, { _ in door.pass() }, then: { _ in answers += 1 })
    tasks.io("tiles", tiles, { _ in door.pass() }, then: { _ in answers += 1 })
    tasks.io("file 1", { door.pass() }, then: { _ in answers += 1 })
    tasks.io("file 2", { door.pass() }, then: { _ in answers += 1 })
    _ = tasks.compute("opens", .selected, { _ in door.open(4) }, then: { _ in answers += 1 })
    await Self.quiet(tasks)
    #expect(answers == 5)
  }

  // MARK: Waiting

  @Test func aWaitingJobIsNotBusyAndGivesItsPlaceAway() async {
    let tasks = ThreadTasks(cores: 2)
    let tile = Latch<Int>(tasks, "tile")
    var got: [Int] = []
    _ = tasks.compute("horizon", .selected, { _ in tile.wait() }, then: { got.append($0) })
    await Self.quiet(tasks)
    #expect(got.isEmpty && tile.value == nil)
    // The one place is free again: another job runs while the first still waits.
    _ = tasks.compute("altitude", .selected, { _ in 7 }, then: { got.append($0) })
    await Self.quiet(tasks)
    #expect(got == [7])
    tile.open(1)
    tile.open(2)
    #expect(tasks.busyCount > 0, "from the arrival on it is busy")
    await Self.quiet(tasks)
    #expect(got == [7, 1])
    #expect(tile.value == 1)
  }

  @Test func theBackgroundDoesNotRunAheadWhileItsJobWaits() async {
    let tasks = ThreadTasks(cores: 3)
    let tile = Latch<Bool>(tasks, "tile")
    let log = Log()
    _ = tasks.compute("step 1", .background, { _ in log.add("step 1 \(tile.wait())") }, then: { _ in })
    _ = tasks.compute("step 2", .background, { _ in log.add("step 2") }, then: { _ in })
    await Self.until("only the queued step to be busy") { tasks.busyLabels == ["step 2"] }
    #expect(log.all.isEmpty)
    tile.open(true)
    await Self.quiet(tasks)
    #expect(log.all == ["step 1 true", "step 2"])
  }

  @Test func neverLooksQuietBetweenAnArrivalAndItsUse() async {
    let tasks = ThreadTasks(cores: 4)
    for round in 0..<300 {
      let tile = Latch<Int>(tasks, "tile")
      var used = 0
      for _ in 0..<3 { _ = tasks.compute("ray", .selected, { _ in tile.wait() }, then: { used += $0 }) }
      await Self.quiet(tasks)
      #expect(used == 0)
      tile.open(1)
      // The main thread is here, so no answer can come: whatever the threads do, it stays busy.
      for _ in 0..<200 where tasks.busyCount < 3 {
        Issue.record("round \(round): \(tasks.busyCount) busy: \(tasks.busyLabels)")
        break
      }
      await Self.quiet(tasks)
      #expect(used == 3)
    }
  }

  @Test func manyWaitingJobsDoNotStopTheOthers() async {
    let tasks = ThreadTasks(cores: 3)
    let tile = Latch<Int>(tasks, "tile")
    var used = 0
    for _ in 0..<100 { _ = tasks.compute("ray", .selected, { _ in tile.wait() }, then: { used += $0 }) }
    await Self.until("the threads to be used up") { tasks.busyCount == 100 - 34 }
    tile.open(1)
    await Self.quiet(tasks)
    #expect(used == 100)
  }

  @Test func waitingOnAForeignThreadCountsNothing() {
    let tasks = ThreadTasks(cores: 2)
    #expect(tasks.waiting("test") { tasks.busyCount } == 0)
    #expect(tasks.busyCount == 0)
  }

  // MARK: The end

  @Test func endDropsWhatWaitsCancelsWhatRunsAndAnswersNothing() async {
    let tasks = ThreadTasks(cores: 2)
    let started = Door()
    let log = Log()
    _ = tasks.compute(
      "running", .selected,
      { flag in
        started.open()
        while !flag.isCancelled { Thread.sleep(forTimeInterval: 0.001) }
        log.add("ended")
      }, then: { _ in Issue.record("running answered") })
    _ = tasks.compute("queued", .selected, { _ in Issue.record("queued ran") }, then: { _ in })
    tasks.main("post") { Issue.record("post ran") }
    started.pass()
    #expect(tasks.end(timeoutMs: 5000) == [])
    #expect(log.all == ["ended"])
    _ = tasks.compute("after", .selected, { _ in Issue.record("after ran") }, then: { _ in })
    tasks.io("after", { Issue.record("after ran") }, then: { _ in })
    await Self.quiet(tasks)
  }

  @Test func endNamesTheJobsThatDoNotEnd() async {
    let tasks = ThreadTasks(cores: 3)
    let door = Door()
    let started = Door()
    tasks.io(
      "stuck",
      {
        started.open()
        door.pass()
      }, then: { _ in })
    started.pass()
    #expect(tasks.end(timeoutMs: 20) == ["stuck"])
    door.open()
    #expect(tasks.end(timeoutMs: 5000) == [])
    await Self.quiet(tasks)
  }

  @Test func droppedTasksEndTheirThreads() async throws {
    struct Seen { weak var thread: Thread? }
    let seen = Mutex(Seen())
    var tasks: ThreadTasks? = ThreadTasks(cores: 2)
    _ = tasks?.compute("work", .selected, { _ in seen.withLock { $0.thread = Thread.current } }, then: { _ in })
    if let tasks { await Self.quiet(tasks) }
    #expect(seen.withLock { $0.thread != nil }, "it waits for the next job")
    tasks = nil
    await Self.until("the thread to end") { seen.withLock { $0.thread == nil } }
  }
}
