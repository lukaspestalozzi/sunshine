/// What an HTTP engine that does not say whether a request got a connection knows of its servers' open
/// ones (NETW-6: 10 s for a connection). It keeps a connection open after its last answer; how long, it
/// does not say either, and the server may end it sooner. The times are milliseconds of one stopwatch.
public struct KeptConnections: Sendable {
  /// So long after a server's last word a connection to it certainly stands.
  static let certainMs = 30_000.0
  /// And so long one may: longer than servers usually keep one that is idle.
  static let possibleMs = 600_000.0
  /// The app gives a request up without need of its answer at any time, but for silence not sooner than
  /// after 10 s, less a moment between the start of its timer and that of the request.
  static let silenceMs = 9000.0

  private var heard: [String: Double] = [:]

  public init() {}

  /// A server has shown its certificate, or sent a part of an answer.
  public mutating func heard(_ server: String, at now: Double) { heard[server] = now }

  /// A request has failed, or was given up `ms` after its start, before a word of its server.
  public mutating func endedInSilence(_ server: String, isGivenUp: Bool, after ms: Double) {
    if !isGivenUp || ms >= Self.silenceMs { heard[server] = nil }
  }

  /// A connection broke while the answer came.
  public mutating func broke(_ server: String) { heard[server] = nil }

  /// What a request to the server that starts now is told of its connection; nil: nothing is known.
  public func event(for server: String, at now: Double) -> HttpEvent? {
    guard let last = heard[server] else { return nil }
    if now - last < Self.certainMs { return .connected }
    return now - last < Self.possibleMs ? .mayBeConnected : nil
  }
}
