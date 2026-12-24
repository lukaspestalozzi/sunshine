import SunshinePlatform
import Synchronization
import Testing

struct CancelTests {
  @Test func runsItsActionOnce() {
    let runs = Mutex(0)
    let cancel = Cancel { runs.withLock { $0 += 1 } }
    #expect(runs.withLock { $0 } == 0)
    cancel.cancel()
    cancel.cancel()
    #expect(runs.withLock { $0 } == 1)
    Cancel.ended().cancel()
  }

  @Test func letsGoOfWhatItHeldOnceCancelled() {
    final class Held: Sendable {}
    var held: Held? = Held()
    weak let seen = held
    let cancel = Cancel { [held] in _ = held }
    held = nil
    #expect(seen != nil)
    cancel.cancel()
    #expect(seen == nil)
  }

  @Test func droppingItCancelsNothing() {
    let runs = Mutex(0)
    do { _ = Cancel { runs.withLock { $0 += 1 } } }
    #expect(runs.withLock { $0 } == 0)
  }

  @Test func aBusyTokenEndsOnceAndAlsoWhenItIsDropped() {
    let ends = Mutex(0)
    let token = BusyToken { ends.withLock { $0 += 1 } }
    token.end()
    token.end()
    #expect(ends.withLock { $0 } == 1)
    do { _ = BusyToken { ends.withLock { $0 += 1 } } }
    #expect(ends.withLock { $0 } == 2)
  }
}
