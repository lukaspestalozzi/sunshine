import Dispatch
import Foundation
import SunshineCore
import Synchronization

/// The one implementation of `Tasks` (design D5.1), on the device and under test: compute threads,
/// one I/O thread per database, two for other files, and the count of what is busy.
///
/// Compute: `cores - 1` jobs run at once, at least 1, and at most half of these places go to the
/// background lane (at least 1, or its work would never be done). A job that waits for a tile gives
/// its place to a selected job, so that waiting for the network never stops what the user waits
/// for; a waiting background job keeps its lane's place, so the background never runs ahead.
public final class ThreadTasks: Tasks {
  public let computeThreads: Int
  private let compute: WorkerPool
  private let files = WorkerPool(name: "files", limit: 2, backgroundLimit: 0)
  private let databases = Mutex<[String: WorkerPool]>([:])
  private let ledger = BusyLedger()
  private let hasEnded = Atomic(false)

  /// `cores`: how many the device has; `ProcessInfo.processInfo.activeProcessorCount`.
  public init(cores: Int) {
    let threads = max(1, cores - 1)
    computeThreads = threads
    compute = WorkerPool(name: "compute", limit: threads, backgroundLimit: max(1, threads / 2))
  }

  deinit {
    for pool in [compute, files] + databases.withLock({ Array($0.values) }) { pool.stop() }
  }

  // MARK: Tasks

  public func compute<T: Sendable>(
    _ label: String, _ lane: Lane, _ work: @escaping @Sendable (CancelFlag) -> T,
    then: @escaping @MainActor (T) -> Void
  ) -> Cancel {
    let cancelled = SharedFlag()
    let flag = CancelFlag { cancelled.isSet }
    ledger.begin(label)
    let job = WorkerPool.Job(
      label: label, lane: lane,
      run: { [self] in
        let result = work(flag)
        finish(label, unless: cancelled) { then(result) }
      },
      drop: { [ledger] in
        cancelled.set()
        ledger.end(label)
      },
      interrupt: { cancelled.set() })
    compute.submit(job)
    // Weak: who keeps the `Cancel` after the end must not keep the job and what its `then` holds.
    return Cancel { [compute, weak job] in
      cancelled.set()
      if let job { compute.withdraw(job) }
    }
  }

  public func io<T: Sendable>(
    _ label: String, _ work: @escaping @Sendable () -> T, then: @escaping @MainActor (T) -> Void
  ) {
    submit(label, to: files, work, then: then)
  }

  public func io<T: Sendable>(
    _ label: String, _ database: SQLiteDatabase, _ work: @escaping @Sendable (SQLiteDatabase) -> T,
    then: @escaping @MainActor (T) -> Void
  ) {
    let pool = databases.withLock { pools in
      if let pool = pools[database.name] { return pool }
      let pool = WorkerPool(name: database.name, limit: 1, backgroundLimit: 0)
      pools[database.name] = pool
      // After `end()` nothing may start a thread again.
      if hasEnded.load(ordering: .sequentiallyConsistent) { pool.stop() }
      return pool
    }
    submit(label, to: pool, { work(database) }, then: then)
  }

  public func main(_ label: String, _ f: @escaping @MainActor () -> Void) {
    ledger.begin(label)
    finish(label, unless: nil, f)
  }

  public func busy(_ label: String) -> BusyToken {
    ledger.begin(label)
    return BusyToken { [ledger] in ledger.end(label) }
  }

  public func waiting<T>(_ label: String, _ block: () -> T) -> T {
    guard let worker = Worker.current, let job = worker.job, !worker.isWaiting else { return block() }
    worker.isWaiting = true
    worker.pool.waitingBegan(job)
    ledger.end(job.label)
    defer {
      ledger.begin(job.label)
      worker.pool.waitingEnded(job)
      worker.isWaiting = false
    }
    return block()
  }

  // MARK: What a harness reads

  /// How many pieces of work are busy: jobs that wait to run, that run or whose result waits for
  /// the main thread, `main` posts, tokens. 0 is the first point of idle (design D5.3).
  public var busyCount: Int { ledger.count }

  /// What is busy, by label, each with its number when it is more than 1, sorted.
  public var busyLabels: [String] { ledger.labels }

  /// Calls `f` on the main thread, once, when the busy count is 0 for the first time from now on;
  /// at the next turn of the main thread when it is 0 already. The count may be higher again when
  /// `f` runs: read it.
  public func whenQuiet(_ f: @escaping @MainActor () -> Void) {
    ledger.whenQuiet(f)
  }

  /// Ends every thread: jobs that have not started are dropped, running ones are cancelled, and no
  /// `then` is called any more, nor is a job taken. Blocks until the threads have ended, at most
  /// `timeoutMs`, and gives the labels of the jobs that still run then (design D6.5).
  public func end(timeoutMs: Int) -> [String] {
    hasEnded.store(true, ordering: .sequentiallyConsistent)
    let pools = [compute, files] + databases.withLock { Array($0.values) }
    for pool in pools { pool.stop() }
    let deadline = Date(timeIntervalSinceNow: Double(timeoutMs) / 1000)
    return pools.flatMap { $0.join(until: deadline) }.sorted()
  }

  // MARK: Parts

  private func submit<T: Sendable>(
    _ label: String, to pool: WorkerPool, _ work: @escaping @Sendable () -> T, then: @escaping @MainActor (T) -> Void
  ) {
    ledger.begin(label)
    pool.submit(
      WorkerPool.Job(
        label: label, lane: .selected,
        run: { [self] in
          let result = work()
          finish(label, unless: nil) { then(result) }
        },
        drop: { [ledger] in ledger.end(label) },
        interrupt: {}))
  }

  /// Calls `f` on the main thread, unless the job was cancelled before or the tasks have ended, and
  /// then counts the job as done.
  private func finish(_ label: String, unless cancelled: SharedFlag?, _ f: @escaping @MainActor () -> Void) {
    postToMain { [self] in
      if cancelled?.isSet != true, !hasEnded.load(ordering: .sequentiallyConsistent) { f() }
      ledger.end(label)
    }
  }
}

private func postToMain(_ f: @escaping @MainActor () -> Void) {
  DispatchQueue.main.async { MainActor.assumeIsolated(f) }
}

/// A flag that is set once and read from any thread.
final class SharedFlag: Sendable {
  private let flag = Atomic(false)
  var isSet: Bool { flag.load(ordering: .relaxed) }
  func set() { flag.store(true, ordering: .relaxed) }
}

/// Counts what is busy, by label.
private final class BusyLedger: Sendable {
  private struct State {
    var count = 0
    var byLabel: [String: Int] = [:]
    var waiters: [@MainActor () -> Void] = []
  }

  private let state = Mutex(State())

  var count: Int { state.withLock { $0.count } }

  var labels: [String] {
    state.withLock { $0.byLabel.map { $1 == 1 ? $0 : "\($0) ×\($1)" }.sorted() }
  }

  func begin(_ label: String) {
    state.withLock {
      $0.count += 1
      $0.byLabel[label, default: 0] += 1
    }
  }

  func end(_ label: String) {
    let quiet = state.withLock { state -> [@MainActor () -> Void] in
      state.count -= 1
      let left = state.byLabel[label, default: 0] - 1
      state.byLabel[label] = left == 0 ? nil : left
      guard state.count == 0 else { return [] }
      defer { state.waiters = [] }
      return state.waiters
    }
    for f in quiet { postToMain(f) }
  }

  func whenQuiet(_ f: @escaping @MainActor () -> Void) {
    let now = state.withLock { state in
      if state.count > 0 { state.waiters.append(f) }
      return state.count == 0
    }
    if now { postToMain(f) }
  }
}

/// What a thread of a pool runs. Its members are used on that thread only, once it has started.
private final class Worker: @unchecked Sendable {
  private static let key = "sunshine.worker"

  let pool: WorkerPool
  private(set) var job: WorkerPool.Job?
  var isWaiting = false

  private init(pool: WorkerPool, first: WorkerPool.Job) {
    self.pool = pool
    job = first
  }

  /// The worker whose job is calling; nil on a thread of nobody's pool.
  static var current: Worker? { Thread.current.threadDictionary[key] as? Worker }

  static func start(pool: WorkerPool, first: WorkerPool.Job) {
    // The worker, not the thread's closure, holds the first job, so that it can let go of it.
    let worker = Worker(pool: pool, first: first)
    let thread = Thread {
      Thread.current.threadDictionary[key] = worker
      worker.run()
      Thread.current.threadDictionary[key] = nil
    }
    thread.name = pool.name
    thread.stackSize = 1 << 20
    thread.qualityOfService = .userInitiated
    thread.start()
  }

  private func run() {
    while job != nil {
      runJob()
      job = pool.next()
    }
  }

  /// In a function of its own, so that a thread that sleeps holds nothing of the job it ran last.
  private func runJob() {
    guard let job else { return }
    #if canImport(ObjectiveC)
      // Apple's frameworks autorelease: free it after each job, not at the end of the thread.
      autoreleasepool { job.run() }
    #else
      job.run()
    #endif
    pool.ended(job)
    self.job = nil
  }
}

/// Threads that run jobs of two lanes, each lane in the order of the calls.
private final class WorkerPool: @unchecked Sendable {
  final class Job: Sendable {
    let label: String
    let lane: Lane
    let run: @Sendable () -> Void
    /// Called instead of `run` when the job is taken back before it has started.
    let drop: @Sendable () -> Void
    /// Tells a running job that nobody wants its result.
    let interrupt: @Sendable () -> Void

    init(
      label: String, lane: Lane, run: @escaping @Sendable () -> Void, drop: @escaping @Sendable () -> Void,
      interrupt: @escaping @Sendable () -> Void
    ) {
      self.label = label
      self.lane = lane
      self.run = run
      self.drop = drop
      self.interrupt = interrupt
    }
  }

  /// Also the threads' name, for a debugger and a crash's report.
  let name: String
  /// How many jobs run at once, those that wait not counted.
  private let limit: Int
  /// How many places the background lane has, its waiting jobs counted.
  private let backgroundLimit: Int
  /// How many threads there are at most: every place, and jobs that wait.
  private let threadLimit: Int

  private let condition = NSCondition()
  // Guarded by `condition`:
  private var queued: [Lane: [Job]] = [.selected: [], .background: []]
  private var running: [ObjectIdentifier: Job] = [:]
  private var waitingJobs = 0
  private var backgroundJobs = 0
  private var threads = 0
  /// Threads without a job, and the jobs that were given to them and not yet picked up. A job in
  /// `handed` counts as running, and there are never more of them than sleepers.
  private var sleepers = 0
  private var handed: [Job] = []
  private var isStopped = false

  init(name: String, limit: Int, backgroundLimit: Int) {
    self.name = name
    self.limit = limit
    self.backgroundLimit = backgroundLimit
    threadLimit = limit + 32
  }

  func submit(_ job: Job) {
    condition.lock()
    let refused = isStopped
    if !refused {
      queued[job.lane]?.append(job)
      dispatch()
    }
    condition.unlock()
    if refused { job.drop() }
  }

  /// Takes a job back that has not started.
  func withdraw(_ job: Job) {
    condition.lock()
    let index = queued[job.lane]?.firstIndex { $0 === job }
    if let index { queued[job.lane]?.remove(at: index) }
    condition.unlock()
    if index != nil { job.drop() }
  }

  /// The calling thread's job has ended; the thread then calls `next()`.
  func ended(_ job: Job) {
    condition.lock()
    running[ObjectIdentifier(job)] = nil
    if job.lane == .background { backgroundJobs -= 1 }
    condition.unlock()
  }

  /// The next job of the calling thread: blocks until there is one, and gives nil when the thread is
  /// to end.
  func next() -> Job? {
    condition.lock()
    defer { condition.unlock() }
    sleepers += 1
    dispatch()
    while handed.isEmpty, !isStopped, sleepers <= limit { condition.wait() }
    sleepers -= 1
    if !handed.isEmpty { return handed.removeFirst() }
    threads -= 1
    condition.broadcast()
    return nil
  }

  func waitingBegan(_ job: Job) {
    condition.lock()
    waitingJobs += 1
    dispatch()
    condition.unlock()
  }

  /// The job runs on at once, also when its place has been given away: for a moment one job more
  /// than the limit runs, and no other starts until there is a place again.
  func waitingEnded(_ job: Job) {
    condition.lock()
    waitingJobs -= 1
    condition.unlock()
  }

  func stop() {
    condition.lock()
    isStopped = true
    let dropped = Lane.allCases.flatMap { queued[$0] ?? [] }
    queued = [:]
    let interrupted = Array(running.values)
    condition.broadcast()
    condition.unlock()
    for job in dropped { job.drop() }
    for job in interrupted { job.interrupt() }
  }

  /// Waits for the end of the threads of a stopped pool; gives the labels of the jobs that still run
  /// at the deadline.
  func join(until deadline: Date) -> [String] {
    condition.lock()
    defer { condition.unlock() }
    while threads > 0 {
      if !condition.wait(until: deadline) { return running.values.map(\.label) }
    }
    return []
  }

  /// Starts what may start now. Call it with the condition locked.
  private func dispatch() {
    while !isStopped, sleepers > handed.count || threads < threadLimit, let job = takeStartable() {
      running[ObjectIdentifier(job)] = job
      if job.lane == .background { backgroundJobs += 1 }
      if sleepers > handed.count {
        handed.append(job)
        condition.signal()
      } else {
        threads += 1
        Worker.start(pool: self, first: job)
      }
    }
  }

  private func takeStartable() -> Job? {
    guard running.count - waitingJobs < limit else { return nil }
    if let first = queued[.selected]?.first {
      queued[.selected]?.removeFirst()
      return first
    }
    if backgroundJobs < backgroundLimit, let first = queued[.background]?.first {
      queued[.background]?.removeFirst()
      return first
    }
    return nil
  }
}
