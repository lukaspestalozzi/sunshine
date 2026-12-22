import Foundation
import SunshineCore
import SunshinePlatform

// The one protocol between the driver and the agent (design D6.2). A message is a `SideRequest`; the
// agent answers it with a `SideResponse` or a `SideError`. `DirectSide` calls the agent in the same
// process, `LinkSide` sends the message through a socket: both reach the same `Agent.handle`, so a
// message cannot mean two things on two devices.

public enum SideRequest: Sendable, Codable {
  /// The first message after a connection: who is there.
  case hello
  /// D6.5: tears the last scenario down, wipes, and takes over the new world. Launches nothing.
  case newScenario(ScenarioSeed)
  /// After a start of the process inside a scenario: takes over the world, wipes nothing.
  case resume(SeamState)
  case launch(LaunchRequest)
  /// Moves S and fires what is due up to there. The driver never passes a due instant (STEPS 5.4).
  case setTime(Instant)
  case nextDue
  /// `isLast` false: S moves on at once, nothing touches or reads the screen before the next message.
  case idle(limitMs: Int, isLast: Bool)
  case deliver(HttpDelivery)
  /// Several in this order, each complete before the next (STEPS 5.4).
  case deliverAll([HttpDelivery])
  case setConnectivity(ConnectivityState)
  case location(LocationCommand)
  case storage(StorageCommand)
  case system(SystemCommand)
  case background(BackgroundCommand)
  case overrides(OverrideCommand)
  case read(SideQuery)
  /// Steps 87 and 188's action, called as the screen reader calls it.
  case accessibilityAction(name: String, id: String)
  /// Fingers as samples through the app's own door (D5.5): the model's gestures, and on the
  /// simulator the tilt and what spike S1 gives to it. One path per finger, in pt of the window; `id`
  /// is `map` or `time-tape`.
  case touches(id: String, [[TimedPoint]])
  /// The window's size changed (steps 44, 45, 251) where the agent gives the window its size.
  case resize(WindowMetrics)
  case pixels(PixelArea)
  case run(WorkRequest)
  /// A command to the stub of the self-test (`Stub/StubApp.swift`); the app refuses it.
  case stub(String)
}

public enum SideResponse: Sendable, Codable {
  case done
  case hello(processID: Int32)
  case isolation(IsolationReport)
  case due(DueReport)
  case instant(Instant?)
  case idle(IdleReport)
  case answer(SideAnswer)
  case pixels(PixelBlock)
  case work(WorkResult)
  case failed(SideError)
}

/// Why the agent could not do what a message asks. A step that meets it fails, but for
/// `notOnThisDevice`, which makes the scenario `not run` (QA-3).
public struct SideError: Error, Sendable, Codable, Equatable, CustomStringConvertible {
  public enum Kind: String, Sendable, Codable {
    /// The device cannot do it, by the table of D6.6.
    case notOnThisDevice
    /// No handler answers the message: its package is not built yet, or the stub has none of it.
    case noHandler
    /// The app is not running, or shows no such element or action.
    case refused
    case broken
  }
  public var kind: Kind
  public var description: String
  public init(_ kind: Kind, _ description: String) {
    self.kind = kind
    self.description = description
  }
}

public protocol Side: Sendable {
  /// Sends one message and waits for its answer; throws the `SideError` that the agent gives.
  func send(_ r: SideRequest) async throws -> SideResponse
}

/// The members of D6.2, each one message.
extension Side {
  public func newScenario(_ seed: ScenarioSeed) async throws -> IsolationReport {
    guard case .isolation(let report) = try await send(.newScenario(seed)) else { throw unexpected("newScenario") }
    return report
  }
  public func resume(_ state: SeamState) async throws { _ = try await send(.resume(state)) }
  public func launch(_ start: LaunchRequest) async throws { _ = try await send(.launch(start)) }
  @discardableResult
  public func setTime(_ s: Instant) async throws -> DueReport {
    guard case .due(let report) = try await send(.setTime(s)) else { throw unexpected("setTime") }
    return report
  }
  public func nextDue() async throws -> Instant? {
    guard case .instant(let due) = try await send(.nextDue) else { throw unexpected("nextDue") }
    return due
  }
  public func idle(limitMs: Int, isLast: Bool = true) async throws -> IdleReport {
    guard case .idle(let report) = try await send(.idle(limitMs: limitMs, isLast: isLast)) else {
      throw unexpected("idle")
    }
    return report
  }
  public func deliver(_ e: HttpDelivery) async throws { _ = try await send(.deliver(e)) }
  public func deliver(_ all: [HttpDelivery]) async throws { _ = try await send(.deliverAll(all)) }
  public func setConnectivity(_ c: ConnectivityState) async throws { _ = try await send(.setConnectivity(c)) }
  public func location(_ c: LocationCommand) async throws { _ = try await send(.location(c)) }
  public func storage(_ c: StorageCommand) async throws { _ = try await send(.storage(c)) }
  public func system(_ c: SystemCommand) async throws { _ = try await send(.system(c)) }
  public func background(_ c: BackgroundCommand) async throws { _ = try await send(.background(c)) }
  public func overrides(_ c: OverrideCommand) async throws { _ = try await send(.overrides(c)) }
  public func read(_ q: SideQuery) async throws -> SideAnswer {
    guard case .answer(let answer) = try await send(.read(q)) else { throw unexpected("read") }
    return answer
  }
  /// `on`: the element's test id.
  public func accessibilityAction(_ name: String, on id: String) async throws {
    _ = try await send(.accessibilityAction(name: name, id: id))
  }
  public func touches(_ fingers: [[TimedPoint]], on id: String) async throws {
    _ = try await send(.touches(id: id, fingers))
  }
  public func resize(_ window: WindowMetrics) async throws { _ = try await send(.resize(window)) }
  public func pixels(_ area: PixelArea) async throws -> PixelBlock {
    guard case .pixels(let block) = try await send(.pixels(area)) else { throw unexpected("pixels") }
    return block
  }
  public func run(_ work: WorkRequest) async throws -> WorkResult {
    guard case .work(let result) = try await send(.run(work)) else { throw unexpected("run") }
    return result
  }
  public func stub(_ command: String) async throws { _ = try await send(.stub(command)) }

  private func unexpected(_ message: String) -> SideError {
    SideError(.broken, "the agent answered \(message) with another message's answer")
  }
}
