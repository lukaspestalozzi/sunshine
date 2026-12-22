import SunshinePlatform
import Testing

@testable import SunshineAgent

@MainActor
@Suite("The simulated network")
struct SimulatedConnectivityTests {
  /// The app asks before every tile. A closure that lies bare in a `Mutex` is wrapped once more by
  /// every access, and the release of a long chain of wrappers ends the process.
  @Test func manyReadsLeaveTheListenerAsItWas() {
    var heard: [Bool] = []
    do {
      let network = SimulatedConnectivity(.online)
      network.onChange { heard.append($0) }
      for _ in 0..<1_000_000 { _ = network.isOnline }
      network.set(.offline)
    }
    #expect(heard == [false])
  }
}
