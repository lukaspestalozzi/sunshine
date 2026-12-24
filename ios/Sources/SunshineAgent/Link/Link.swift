import Foundation
import Synchronization

/// The driver's end of the link: sends one message at a time and waits for its answer. A thread of
/// its own reads and writes, so that no thread of Swift's pool blocks.
public final class LinkSide: Side {
  private let socket: StreamSocket
  private let queue = DispatchQueue(label: "sunshine.link")

  public init(_ socket: StreamSocket) { self.socket = socket }

  public func send(_ r: SideRequest) async throws -> SideResponse {
    let frame = try Framing.encode(r)
    let response: SideResponse = try await withCheckedThrowingContinuation { done in
      queue.async { [socket] in
        done.resume(
          with: Result {
            try socket.write(frame)
            return try Framing.read(SideResponse.self, socket.read)
          })
      }
    }
    if case .failed(let error) = response { throw error }
    return response
  }

  /// Ends the connection; a message that waits throws `LinkError.closed`.
  public func close() { socket.shutDown() }
}

/// The agent's end of the link: answers message after message until the driver goes.
public final class LinkServer: Sendable {
  private let socket: StreamSocket

  public init(_ socket: StreamSocket) { self.socket = socket }

  /// Reads on a thread of its own; `answer` runs on the main actor. `ended` is called once, when the
  /// connection is over.
  public func serve(
    _ answer: @escaping @MainActor @Sendable (SideRequest) async -> SideResponse,
    ended: @escaping @MainActor @Sendable () -> Void = {}
  ) {
    let socket = socket
    let thread = Thread {
      while let request = try? Framing.read(SideRequest.self, socket.read) {
        let answered = DispatchSemaphore(value: 0)
        let frame = Mutex<Data?>(nil)
        Self.onMain {
          let response = await answer(request)
          let data = Self.frame(of: response)
          frame.withLock { $0 = data }
          answered.signal()
        }
        answered.wait()
        guard let data = frame.withLock({ $0 }), (try? socket.write(data)) != nil else { break }
      }
      socket.shutDown()
      Self.onMain { ended() }
    }
    thread.name = "sunshine.agent-link"
    thread.start()
  }

  public func close() { socket.shutDown() }

  private static func onMain(_ f: @escaping @MainActor @Sendable () async -> Void) {
    Task { @MainActor in await f() }
  }

  private static func frame(of response: SideResponse) -> Data? {
    if let data = try? Framing.encode(response) { return data }
    return try? Framing.encode(SideResponse.failed(SideError(.broken, "the agent's answer cannot be written")))
  }
}

/// The agent in the same process, by the same messages without a socket.
public struct DirectSide: Side {
  private let agent: @MainActor @Sendable () -> Agent?

  /// `agent`: the one of the running process; nil when none runs.
  public init(_ agent: @escaping @MainActor @Sendable () -> Agent?) { self.agent = agent }

  public func send(_ r: SideRequest) async throws -> SideResponse {
    guard let agent = await agent() else { throw LinkError.closed }
    let response = await agent.answer(r)
    if case .failed(let error) = response { throw error }
    return response
  }
}
