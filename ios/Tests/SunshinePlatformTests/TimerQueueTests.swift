import SunshineCore
import SunshinePlatform
import Testing

@MainActor
struct TimerQueueTests {
  private let start = Instant(ms: 1_000)

  @Test func givesTheEntriesByInstantAndThenInTheOrderOfScheduling() {
    var queue = TimerQueue()
    var fired: [String] = []
    for (label, ms) in [("late", 20), ("first", 10), ("second", 10), ("now", 0), ("before", -5)] as [(String, Int64)] {
      _ = queue.after(ms, from: start, label) { fired.append(label) }
    }
    #expect(queue.labels == ["now", "before", "first", "second", "late"], "a negative wait counts as 0")
    #expect(queue.next?.due == start)
    while let due = queue.takeDue(at: start + 10) { due.call() }
    #expect(fired == ["now", "before", "first", "second"])
    #expect(queue.next?.due == start + 20)
    #expect(queue.takeDue(at: start + 19) == nil)
  }

  @Test func aCancelledEntryIsGone() {
    var queue = TimerQueue()
    let id = queue.after(5, from: start, "a") { Issue.record("cancelled") }
    _ = queue.after(5, from: start, "b") {}
    queue.cancel(id)
    queue.cancel(id)
    #expect(queue.labels == ["b"])
  }

  @Test func aMotionOf300msHas18Frames() {
    var queue = TimerQueue()
    var seen: [Double] = []
    var dues: [Int64] = []
    _ = queue.animate(300, from: start, "pan") { seen.append($0) }
    while let next = queue.next {
      dues.append(next.due - start)
      queue.takeDue(at: next.due)?.call()
    }
    #expect(dues == [17, 33, 50, 67, 83, 100, 117, 133, 150, 167, 183, 200, 217, 233, 250, 267, 283, 300])
    #expect(seen.last == 1)
    #expect(seen == seen.sorted() && seen.allSatisfy { $0 > 0 && $0 <= 1 })
    #expect(abs(seen[8] - 0.5) < 1e-12)
  }

  @Test(arguments: [(0, [0]), (-1, [0]), (1, [1]), (17, [17]), (20, [17, 20]), (250, nil)] as [(Int64, [Int64]?)])
  func aMotionEndsAtItsEndWithProgress1(ms: Int64, dues: [Int64]?) {
    var queue = TimerQueue()
    var seen: [Double] = []
    var at: [Int64] = []
    _ = queue.animate(ms, from: start, "zoom") { seen.append($0) }
    while let next = queue.next {
      at.append(next.due - start)
      queue.takeDue(at: next.due)?.call()
    }
    #expect(at.last == max(0, ms))
    #expect(seen.last == 1 && seen.dropLast().allSatisfy { $0 < 1 })
    if let dues { #expect(at == dues) } else { #expect(at.count == 15) }
  }

  @Test func theLastFrameComesBeforeATimerSetAfterTheMotionBegan() {
    var queue = TimerQueue()
    var order: [String] = []
    _ = queue.animate(100, from: start, "motion") { if $0 == 1 { order.append("motion") } }
    _ = queue.after(100, from: start, "timer") { order.append("timer") }
    while let next = queue.next { queue.takeDue(at: next.due)?.call() }
    #expect(order == ["motion", "timer"])
  }

  @Test func aFrameCanCancelItsOwnMotion() {
    var queue = TimerQueue()
    var frames = 0
    let id = queue.animate(300, from: start, "pan") { _ in frames += 1 }
    queue.takeDue(at: start + 17)?.call()
    queue.cancel(id)
    #expect(frames == 1 && queue.isEmpty)
  }
}
