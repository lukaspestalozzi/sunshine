import SunshinePlatform
import Testing

@MainActor @Suite struct GuardedTests {
  @Test func manyThreadsChangeItWithoutLosingAChange() async {
    let tasks = ThreadTasks(cores: 5)
    let counts = Guarded<[Int: Int]>([:])
    for job in 0..<40 {
      _ = tasks.compute(
        "count", job.isMultiple(of: 2) ? .selected : .background,
        { _ in for n in 0..<500 { counts.with { $0[n % 7, default: 0] += 1 } } }, then: { _ in })
    }
    await withCheckedContinuation { quiet in tasks.whenQuiet { quiet.resume() } }
    #expect(counts.with { $0.values.reduce(0, +) } == 40 * 500)
    #expect(counts.with { $0.count } == 7)
    #expect(tasks.end(timeoutMs: 2000) == [])
  }
}
