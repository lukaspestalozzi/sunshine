import Foundation
import SunshineAgent
import SunshineCore

/// The steps of STEPS 6.13 over the request log (163 to 172, 174 to 176 and 262; 173 and 243 are the
/// website's). A step about `every request` or a named one fails where there is none: it would prove
/// nothing. Package 06.
extension Registry {
  mutating func requestChecks() {
    counts()
    addresses()
    headers()
    limits()
  }

  private mutating func counts() {
    define(163, "count", "request-kind", "instant", "instant") { world, _, args in
      let kind = try args.requestKind(1)
      var requests = world.log.requests(kind.filter)
      var range = ""
      if args.has(2) {
        guard let from = try world.instant(try args.instant(2)), let to = try world.instant(try args.instant(3)) else {
          throw StepError("the request that an instant names was not sent; \(world.sentSoFar)")
        }
        guard from <= to else { throw StepError("the range ends before it begins") }
        requests = requests.filter { $0.sentAt >= from && $0.sentAt <= to }
        range = " from \(world.seconds(from)) to \(world.seconds(to))"
      }
      let count = kind.countsKeys ? Set(requests.map(\.subject)).count : requests.count
      let bound = try args.count(0)
      guard bound.holds(count) else {
        let which = requests.isEmpty ? world.sentSoFar : world.written(requests)
        throw StepError("found \(count)\(range), not \(bound): \(which)")
      }
    }
    define(167, "request", "instant", "tolerance") { world, _, args in
      let request = try world.sent(try args.request(0))
      guard let expected = try world.instant(try args.instant(1)) else {
        throw StepError("the request that the instant names was not sent; \(world.sentSoFar)")
      }
      var allowed: Double = 0
      if args.has(2) {
        let tolerance = try args.tolerance(2)
        guard let unit = ["ms": 1.0, "s": 1000, "min": 60_000][tolerance.unit] else {
          throw StepError("a time has no tolerance in \(tolerance.unit)")
        }
        allowed = tolerance.value * unit
      }
      guard Double(abs(request.sentAt - expected)) <= allowed else {
        throw StepError("it was sent at \(world.seconds(request.sentAt)), not \(world.seconds(expected))")
      }
    }
    define(168, "request", "duration", "request") { world, _, args in
      let (later, earlier) = (try world.sent(try args.request(0)), try world.sent(try args.request(2)))
      let gap = later.sentAt - earlier.sentAt
      guard gap >= (try args.milliseconds(1)) else {
        throw StepError(
          "it was sent \(gap) ms after it: at \(world.seconds(later.sentAt)) and \(world.seconds(earlier.sentAt))")
      }
    }
    define(169, "key", "duration") { world, _, args in
      let requests = world.log.requests(.one(.tile(.map, try args.key(0))))
      guard requests.count >= 2 else { throw StepError("\(requests.count) such requests were sent: there is no gap") }
      let gaps = NetworkChecks.gaps(requests)
      let shortest = try args.milliseconds(1)
      guard gaps.allSatisfy({ $0 >= shortest }), zip(gaps, gaps.dropFirst()).allSatisfy({ $0 < $1 }) else {
        throw StepError("the gaps are \(gaps.map { "\($0) ms" }.joined(separator: ", "))")
      }
    }
  }

  private mutating func addresses() {
    define(164, "text") { world, _, args in
      let address = try args.text(0)
      guard world.log.entries.contains(where: { $0.url == address }) else {
        throw StepError("no request has that address; \(world.sentSoFar)")
      }
    }
    define(165, "server", "text") { world, _, args in
      let form = try args.text(1)
      for r in try world.someRequests(to: try args.server(0)) where !NetworkChecks.hasForm(r.url, form) {
        throw StepError("a request had the address \(r.url)")
      }
    }
    define(166, "request", "text") { world, _, args in
      let request = try world.sent(try args.request(0))
      guard request.url == (try args.text(1)) else { throw StepError("it was \(request.url)") }
    }
    define(176, "position") { world, _, args in
      let place = try args.position(0)
      for r in world.log.entries {
        if let found = NetworkChecks.coordinate(of: place, in: r) { throw StepError("\(r.url) holds \(found)") }
      }
    }
    define(262, "request") { world, _, args in
      let request = try world.sent(try args.request(0))
      guard args.table.first == ["name", "value"] else { throw StepError("the columns are name and value") }
      let expected = args.table.dropFirst().map { (name: $0[0], value: $0[1]) }
      if let difference = NetworkChecks.difference(request.query, from: expected) {
        throw StepError("\(difference): \(request.url)")
      }
    }
  }

  private mutating func headers() {
    define(170, "server", "text") { world, _, args in
      let header = try await world.filled(try args.text(1))
      let server = try args.server(0)
      let mustCarry = args.word(0) == "every"
      for r in mustCarry ? try world.someRequests(to: server) : world.requests(to: server)
      where try NetworkChecks.carried(r, header) != mustCarry {
        throw StepError("\(r.url) \(mustCarry ? "did not carry it" : "carried it"); its headers: \(r.headerLines)")
      }
    }
    define(171, "server", "text", "text") { world, _, args in
      let (name, start) = (try args.text(1), try await world.filled(try args.text(2)))
      for r in try world.someRequests(to: try args.server(0)) where r.header(name)?.hasPrefix(start) != true {
        throw StepError("\(r.url) did not; its headers: \(r.headerLines)")
      }
    }
    define(172, "request", "text") { world, _, args in
      let request = try world.sent(try args.request(0))
      let mustCarry = args.word(0) == "the"
      guard try NetworkChecks.carried(request, try await world.filled(try args.text(1))) == mustCarry else {
        throw StepError("\(mustCarry ? "it did not carry it" : "it carried it"); its headers: \(request.headerLines)")
      }
    }
  }

  private mutating func limits() {
    define(174, "n", "server") { world, _, args in
      let most = NetworkChecks.mostInProgress(world.requests(to: try args.server(1)))
      if let most, most.count > (try args.whole(0)) {
        throw StepError(
          "\(most.count) were in progress when \(most.at.url) was sent at \(world.seconds(most.at.sentAt))")
      }
    }
    define(175, "n", "server", "duration") { world, _, args in
      let most = NetworkChecks.mostSent(world.requests(to: try args.server(1)), inMs: try args.milliseconds(2))
      if let most, most.count > (try args.whole(0)) {
        throw StepError("\(most.count) were sent in the window that begins at \(world.seconds(most.from.sentAt))")
      }
    }
  }
}

extension World {
  /// The requests to a server for a step about every one of them.
  func someRequests(to server: Server) throws -> [LoggedRequest] {
    let all = requests(to: server)
    guard !all.isEmpty else { throw StepError("no request to \(server.rawValue) has been sent: nothing to check") }
    return all
  }
}

extension LoggedRequest {
  /// For messages.
  var headerLines: String {
    headers.sorted { $0.key < $1.key }.map { "\($0.key): \($0.value)" }.joined(separator: ", ")
  }
}
