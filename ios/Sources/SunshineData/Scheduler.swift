// The one way to the network: the limits, timeouts, retries and pauses of NETW-2 to NETW-9. Stub:
// package 17 writes the body.
import Foundation
import SunshineCore
import SunshinePlatform

/// What a request is for; each class has its own limits (NETW-4) and timeouts (NETW-6).
public enum RequestClass: Sendable, Hashable, CaseIterable {
  case mapTile
  case elevationTile
  case regionTile
  case search
}

/// A whole answer with status 200, 304 or 404.
public struct Answer: Sendable, Hashable {
  public var status: Int
  public var headers: [String: String]
  public var body: Data
  public var receivedAt: Instant

  public init(status: Int, headers: [String: String], body: Data, receivedAt: Instant) {
    self.status = status
    self.headers = headers
    self.body = body
    self.receivedAt = receivedAt
  }
}

public enum RequestFailure: Error, Sendable, Hashable {
  case offline
  case timeout
  case network
  /// Every error status but 404 (NETW-6).
  case status(Int)
  /// Given up before it was sent or answered, because nobody needs it any more.
  case dropped
}

@MainActor public final class Scheduler: Service {
  private let platform: Platform

  public init(platform: Platform) {
    self.platform = platform
  }

  /// Sends a GET request when the limits allow it. `done` comes once, never inside this call, and
  /// not after the `Cancel` was cancelled.
  public func request(
    _ url: String, _ c: RequestClass, headers: [String: String] = [:],
    _ done: @escaping @MainActor (Result<Answer, RequestFailure>) -> Void
  ) -> Cancel {
    platform.clock.after(0, "request") { done(.failure(.dropped)) }
  }

  /// The end of a server's pause (NETW-9); nil when it is not paused.
  public func pausedUntil(host: String) -> Instant? { nil }
}
