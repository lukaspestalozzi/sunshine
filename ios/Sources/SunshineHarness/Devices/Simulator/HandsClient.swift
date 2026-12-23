import Foundation
import SunshineAgent
import Synchronization

/// A command for Hands; `ios/Hands/Hands.swift` says what each does with which values.
struct HandsCommand: Codable, Sendable, Hashable {
  var command: String
  var id = 0
  var bundle = ""
  /// `board`: the system's own screen in place of the app.
  var place: String?
  var x, y, toX, toY, press, speed, hold, scale, degrees, seconds: Double?
  var count, index: Int?
  var to, text, key, type: String?
  /// An element's identifier or label, whole or in part.
  var named, has: String?
  var shift: Bool?

  init(_ command: String) { self.command = command }

  enum CodingKeys: String, CodingKey {
    case id, bundle, x, y, toX, toY, press, speed, hold, scale, degrees, seconds, count, index, to, text, key, type
    case has, shift
    case command = "do"
    case place = "in"
    case named = "is"
  }
}

struct HandsAnswer: Codable, Sendable, Hashable {
  var id: Int?
  /// The first message of a connection has it alone.
  var hello: String?
  /// How long the command took.
  var ms: Double?
  var error: String?
  var number: Double?
  var exists: Bool?
  /// Whether a finger would reach the element now: an icon of another page of the Home Screen exists too.
  var hittable: Bool?
  var label, identifier: String?
  var frame: [Double]?
  var elements: [HandsElement]?
}

/// An element of the accessibility tree; a parent stands before its children.
struct HandsElement: Codable, Sendable, Hashable {
  var type, identifier, label, value, placeholder: String
  var frame: [Double]
  var enabled, selected, focus: Bool
  var parent: Int
}

/// The driver's end of the link to Hands: JSON after its length in 4 bytes, one command at a time.
/// Where Hands has ended, the command in work fails; `simulator.mjs` starts Hands anew, and the next
/// command waits for it.
final class HandsClient: Sendable {
  private struct State {
    var socket: StreamSocket?
    var last = 0
    /// How often in a row Hands did not come. After two times nobody waits for it any more, so that
    /// a run without Hands ends with its report and not at the job's limit.
    var misses = 0
  }
  private let listener: ListeningSocket
  private let spending: Spending?
  private let still: Stillness?
  private let bundle: String
  private let connectSeconds: Double
  private let answerSeconds: Double
  private let state = Mutex(State())
  private let queue = DispatchQueue(label: "sunshine.hands")

  /// A fresh simulator took up to 4 min to start a UI test (the spikes), and once 9 min to fail to: the second
  /// start needs its time too (the audit).
  init(
    _ listener: ListeningSocket, bundle: String, connectSeconds: Double = 900, answerSeconds: Double = 120,
    spending: Spending? = nil, still: Stillness? = nil
  ) {
    self.listener = listener
    self.still = still
    self.spending = spending
    self.bundle = bundle
    self.connectSeconds = connectSeconds
    self.answerSeconds = answerSeconds
  }

  @discardableResult
  func send(_ command: HandsCommand) async throws -> HandsAnswer {
    let moves = !Stillness.looks.contains(command.command)
    if moves { still?.changed() }
    let since = ContinuousClock.now
    defer {
      spending?.add("hands \(command.command)", since: since)
      if moves { still?.touched() }
    }
    return try await blocking(on: queue) { try self.exchange(command) }
  }

  /// On `queue` alone.
  private func exchange(_ command: HandsCommand) throws -> HandsAnswer {
    let socket = try connected()
    var command = command
    command.bundle = bundle
    command.id = state.withLock {
      $0.last += 1
      return $0.last
    }
    // A command that never ends would hold up every scenario after it.
    let limit = DispatchWorkItem { socket.shutDown() }
    DispatchQueue.global().asyncAfter(deadline: .now() + answerSeconds, execute: limit)
    defer { limit.cancel() }
    do {
      let json = try JSONEncoder().encode(command)
      try socket.write(Self.length(json.count) + json)
      let answer = try Self.read(socket)
      guard answer.id == command.id else {
        throw LinkError.broken("the answer to \(command.id) has the number \(answer.id ?? 0)")
      }
      if let error = answer.error { throw SideError(.refused, "Hands, \(command.command): \(error)") }
      return answer
    } catch let error as SideError {
      throw error
    } catch {
      socket.shutDown()
      state.withLock { $0.socket = nil }
      throw SideError(
        .broken, "Hands ended in the command \(command.command) or took over \(Int(answerSeconds)) s: \(error)")
    }
  }

  /// Whether a command would go out at once.
  var isConnected: Bool { state.withLock { $0.socket != nil } }

  /// The device has gone, and Hands with it: the next command waits for the one that comes after it.
  func forget() {
    state.withLock {
      $0.socket?.shutDown()
      $0.socket = nil
    }
  }

  private func connected() throws -> StreamSocket {
    if let socket = state.withLock({ $0.socket }) { return socket }
    guard state.withLock({ $0.misses < 2 }) else { throw SideError(.broken, "Hands is gone for good") }
    let end = Date(timeIntervalSinceNow: connectSeconds)
    while true {
      let left = end.timeIntervalSinceNow
      guard left > 0, let socket = try? listener.accept(timeoutMs: Int32(left * 1000)) else {
        state.withLock { $0.misses += 1 }
        throw SideError(.broken, "Hands did not connect within \(Int(connectSeconds)) s")
      }
      // The connection of a Hands that has ended since may still wait here.
      guard (try? Self.read(socket))?.hello != nil else { continue }
      state.withLock {
        $0.socket = socket
        $0.misses = 0
      }
      return socket
    }
  }

  private static func read(_ socket: StreamSocket) throws -> HandsAnswer {
    let count = try socket.read(4).reduce(0) { $0 << 8 | Int($1) }
    guard count <= Framing.longest else { throw LinkError.broken("a message of \(count) bytes") }
    return try JSONDecoder().decode(HandsAnswer.self, from: try socket.read(count))
  }

  static func length(_ n: Int) -> Data { Data([24, 16, 8, 0].map { UInt8(n >> $0 & 0xff) }) }
}
