import Foundation

/// The boundary of the app's HTTP code (design D5.1): one GET request and what comes back. Limits,
/// timeouts, retries and caching are the app's own, in `SunshineData`'s scheduler.
public protocol HttpEngine: Sendable {
  /// Hands a request to the network. The events come on the main actor, in this order: `connected`,
  /// `headers`, `progress` any number of times, and `done` or `failed` as the last one. `failed` can
  /// come at any point. After the `Cancel` was cancelled, no event comes.
  func start(_ r: HttpRequest, _ events: @escaping @MainActor (HttpEvent) -> Void) -> Cancel
}

/// A GET request. The scheduler sets the User-Agent (NETW-2) and the Accept-Language among the headers: an
/// engine that adds one of its own where there is none would send the languages of the device.
public struct HttpRequest: Sendable, Hashable, Codable {
  public var url: String
  public var headers: [String: String]

  public init(url: String, headers: [String: String] = [:]) {
    self.url = url
    self.headers = headers
  }
}

public enum HttpEvent: Sendable, Equatable {
  /// A connection stands (NETW-6: 10 s); also when an open one is used again.
  case connected
  /// In place of `connected`, or before it: the engine may use a connection for the request that it has kept
  /// open. So the lack of one is no reason to fail it (NETW-6), and its silence does not show whether the
  /// server was reached.
  case mayBeConnected
  /// The status and the headers, their names as the server wrote them.
  case headers(status: Int, [String: String])
  /// So many bytes of the body have arrived in all.
  case progress(bytes: Int)
  /// The whole body.
  case done(Data)
  case failed(HttpFailure)
}

/// Why a request got no whole answer. An error status is an answer, not a failure.
public enum HttpFailure: String, Error, Sendable, Codable {
  /// The device has no connection.
  case offline
  /// The engine's own timeout, a backstop that comes after the app's (NETW-6).
  case timeout
  /// Everything else: no such host, a lost connection, a broken answer.
  case network
}

/// Whether the device is online (STATE-2).
public protocol ConnectivitySource: Sendable {
  var isOnline: Bool { get }
  func onChange(_ f: @escaping @MainActor (Bool) -> Void)
}
