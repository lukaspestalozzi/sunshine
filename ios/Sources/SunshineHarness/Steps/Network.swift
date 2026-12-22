import Foundation
import SunshineAgent
import SunshineCore

/// The steps of STEPS 6.2: the network and the simulated servers (5 to 19). The checks of 6.13 are in
/// `NetworkRequests.swift`. Package 06.
extension Registry {
  mutating func network() {
    connectivity()
    answers()
    requestChecks()
  }

  private mutating func connectivity() {
    define(5) { world, _, args in
      let state: ConnectivityState = args.word(1) == "online" ? .online : .offline
      try await world.tell(state)
    }
    define(6) { world, _, _ in try await world.tell(ConnectivityState.onlineThroughMobileData) }
    define(7) { world, _, _ in try await world.tell(ConnectivityState.withoutInternet) }
  }

  private mutating func answers() {
    define(8, "requests", "n", "text") { world, _, args in
      let header = args.has(2) ? try NetworkRules.Header(try args.text(2)) : nil
      try world.network.add(.status(try args.whole(1), header), for: try args.requests(0))
    }
    define(9, "requests", "duration") { world, _, args in
      try world.network.add(.delay(try args.milliseconds(1)), for: try args.requests(0))
    }
    define(10, "requests") { world, _, args in try world.network.add(.silence, for: try args.requests(0)) }
    define(11, "requests") { world, _, args in try world.network.add(.refusal, for: try args.requests(0)) }
    define(12, "requests") { world, _, args in try world.network.add(.networkError, for: try args.requests(0)) }
    define(13, "server") { world, _, args in try world.servers.release(try args.server(0), now: world.now) }
    define(14, "requests") { world, _, args in try world.network.add(.normal, for: try args.requests(0)) }
    define(15, "requests", "defect") { world, _, args in
      try world.network.add(.defect(try NetworkRules.Defect(try args.raw(1))), for: try args.requests(0))
    }
    define(16, "requests", "text") { world, _, args in
      try world.network.add(.header(try NetworkRules.Header(try args.text(1))), for: try args.requests(0))
    }
    define(17, "requests", "n") { world, _, args in
      try world.network.add(.fileSize(kib: try args.whole(1)), for: try args.requests(0))
    }
    define(18, "requests") { world, _, args in
      try world.network.add(.places(try SearchPlaces.geoJSON(args.table)), for: try args.requests(0))
    }
    define(19, "key") { world, _, args in
      world.network.change(args.word(0) == "map" ? .map : .elevation, try args.key(0), at: world.now)
    }
  }
}

extension NetworkRules.Defect {
  /// `{defect}` of STEPS 3.3.
  init(_ written: String) throws {
    if written == "an unreadable body" {
      self = .unreadableBody
    } else if written == "an undecodable file" {
      self = .undecodableFile
    } else if let m = written.wholeMatch(of: /an image of (\d+) × (\d+) px/), let w = Int(m.1), let h = Int(m.2) {
      self = .image(width: w, height: h)
    } else if let m = written.wholeMatch(of: /a pixel of (.+)/) {
      self = .pixel(try StepValues.distance(String(m.1)))
    } else {
      throw StepError("no defect: \(written)")
    }
  }
}
