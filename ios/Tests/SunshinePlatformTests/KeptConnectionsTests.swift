import SunshinePlatform
import Testing

/// NETW-6: what is known of a request's connection where the engine does not say it.
struct KeptConnectionsTests {
  private static let map = "https://tile.opentopomap.org:"
  private static let elevation = "https://tiles.mapterhorn.com:"

  private func heardAt0() -> KeptConnections {
    var kept = KeptConnections()
    kept.heard(Self.map, at: 0)
    return kept
  }

  @Test(arguments: [
    (0.0, HttpEvent.connected), (29_999, .connected), (30_000, .mayBeConnected), (599_999, .mayBeConnected),
    (600_000, nil),
  ])
  func aConnectionIsKeptForAWhileAfterTheLastWord(_ ms: Double, _ event: HttpEvent?) {
    let kept = heardAt0()
    #expect(kept.event(for: Self.map, at: ms) == event)
    #expect(kept.event(for: Self.elevation, at: ms) == nil)
  }

  /// After a failure, and after a timeout of the app's, the next request has to find a connection anew.
  @Test func silenceEndsIt() {
    for (isGivenUp, ms, isKept) in [
      (false, 5.0, false), (true, 9_999, false), (true, 10_001, false), (true, 500, true),
    ] {
      var kept = heardAt0()
      kept.endedInSilence(Self.map, isGivenUp: isGivenUp, after: ms)
      #expect((kept.event(for: Self.map, at: 1000) != nil) == isKept, "\(isGivenUp) \(ms)")
    }
    var kept = heardAt0()
    kept.broke(Self.map)
    #expect(kept.event(for: Self.map, at: 1000) == nil)
    kept.heard(Self.map, at: 2000)
    #expect(kept.event(for: Self.map, at: 2000) == .connected)
  }
}
