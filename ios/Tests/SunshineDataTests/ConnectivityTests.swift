import SunshinePlatform
import Testing

@testable import SunshineData

/// STATE-2: every part of the app hears of a change of the network, and only of a change.
@MainActor
struct ConnectivityTests {
  @Test func tellsEveryListenerOfEachChangeInOrder() {
    let fake = FakePlatform()
    let connectivity = Connectivity(platform: fake.platform)
    var log: [String] = []
    connectivity.onChange { log.append("first \($0)") }
    connectivity.onChange { log.append("second \($0) \(connectivity.isOnline)") }
    #expect(connectivity.isOnline && log.isEmpty)
    fake.connectivity.set(online: false)
    fake.connectivity.set(online: true)
    #expect(log == ["first false", "second false false", "first true", "second true true"])
    connectivity.shutDown()
    fake.connectivity.set(online: false)
    #expect(log.count == 4)
  }

  @Test func aReportOfTheSameStateIsNoChange() {
    final class Source: ConnectivitySource {
      let listener = Guarded<(@MainActor @Sendable (Bool) -> Void)?>(nil)
      var isOnline: Bool { true }
      func onChange(_ f: @escaping @MainActor (Bool) -> Void) { listener.with { $0 = f } }
    }
    let source = Source()
    var platform = FakePlatform().platform
    platform.connectivity = source
    let connectivity = Connectivity(platform: platform)
    var count = 0
    connectivity.onChange { _ in count += 1 }
    source.listener.with { $0 }?(true)
    #expect(count == 0)
  }
}
