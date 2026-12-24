import Foundation
import SunshineAgent
import SunshinePlatform
import Synchronization

/// The agent in the app's process, over the connection of the process that runs now.
final class SimulatorSide: Side {
  private let link = Mutex<LinkSide?>(nil)
  /// How long the app may take for an answer beyond the time that the message itself allows it. An app
  /// that hangs, or that the system has stopped, would hold up the run for good.
  private let limitMs: Int

  private enum Wait { case open, over, late }

  private let spending: Spending?
  private let still: Stillness?
  /// How long an answer takes at most where the app does not hang, and what then looks at the app: a limit
  /// that has passed says only that it hung (DX-5).
  private let hangMs: Int
  private let hangs: (@Sendable (String) -> Void)?

  init(
    limitMs: Int = 60_000, spending: Spending? = nil, still: Stillness? = nil, hangMs: Int = 8_000,
    hangs: (@Sendable (String) -> Void)? = nil
  ) {
    self.limitMs = limitMs
    self.spending = spending
    self.still = still
    self.hangMs = hangMs
    self.hangs = hangs
  }

  /// Whether a process is connected, as far as the last message has shown.
  var isOpen: Bool { link.withLock { $0 != nil } }

  func open(_ side: LinkSide) {
    still?.changed()
    link.withLock { $0 = side }
  }

  func close() {
    still?.changed()
    link.withLock {
      $0?.close()
      $0 = nil
    }
  }

  func send(_ r: SideRequest) async throws -> SideResponse {
    guard let still else { return try await exchange(r) }
    guard case .idle(let limit, let isLast) = r else {
      if Stillness.changes(r) { still.changed() }
      if case .pixels = r, let rest = still.looksPressed { try await Task.sleep(for: rest) }
      return try await exchange(r)
    }
    // Where nothing has happened since the screen was last waited for, it shows all already; the app is
    // asked all the same whether it is idle.
    if isLast, still.isShown {
      let response = try await exchange(.idle(limitMs: limit, isLast: false))
      guard case .idle(let report) = response, report.outcome == .idle, report.didWork, report.events.isEmpty else {
        return note(response, still)
      }
      still.changed()
    }
    let response = note(try await exchange(r), still)
    // The work of this wait, if any, ended before the frame that it waited for.
    if isLast, case .idle(let report) = response, report.outcome == .idle, report.events.isEmpty {
      still.shows(still.changes)
    }
    return response
  }

  /// What the app did in a wait may have changed the screen.
  private func note(_ response: SideResponse, _ still: Stillness) -> SideResponse {
    if case .idle(let report) = response, report.outcome == .idle, !report.didWork, report.events.isEmpty {
      return response
    }
    still.changed()
    return response
  }

  private func exchange(_ r: SideRequest) async throws -> SideResponse {
    guard let side = link.withLock({ $0 }) else { throw LinkError.closed }
    let since = ContinuousClock.now
    defer { spending?.add("app \(Self.name(r))", since: since) }
    var (limitMs, hangMs) = (limitMs, hangMs)
    if case .idle(let own, _) = r {
      limitMs += own
      hangMs += own
    }
    let wait = Guarded(Wait.open)
    if let hangs {
      DispatchQueue.global().asyncAfter(deadline: .now() + .milliseconds(hangMs)) {
        if wait.with({ $0 }) == .open { hangs(Self.name(r)) }
      }
    }
    DispatchQueue.global().asyncAfter(deadline: .now() + .milliseconds(limitMs)) {
      let isLate = wait.with { wait -> Bool in
        guard wait == .open else { return false }
        wait = .late
        return true
      }
      if isLate { side.close() }
    }
    defer { wait.with { if $0 == .open { $0 = .over } } }
    do {
      return try await side.send(r)
    } catch let error as LinkError {
      // The process has gone, or its messages are out of step: the next start makes a new one.
      close()
      guard wait.with({ $0 }) == .late else { throw error }
      throw SideError(.broken, "the app did not answer \(Self.name(r)) within \(limitMs / 1000) s")
    }
  }

  private static func name(_ r: SideRequest) -> String {
    if case .read(.other(let name, _)) = r { return name }
    return Mirror(reflecting: r).children.first?.label ?? "\(r)"
  }

  /// A reading of the harness app itself, which `AgentController` answers, not the app's.
  func harness(_ name: String, _ values: [Double] = []) async throws -> SideAnswer {
    try await read(.other(name: name, values: values.map { "\($0)" }))
  }

  /// A reading of `Side/HarnessReading.swift`.
  func reading<T: Decodable>(_ name: String, as type: T.Type = T.self) async throws -> T {
    guard case .texts(let texts) = try await harness(name), let json = texts.first,
      let reading = try? JSONDecoder().decode(T.self, from: Data(json.utf8))
    else { throw SideError(.broken, "\(name): the harness app gave no \(T.self)") }
    return reading
  }

  func device() async throws -> DeviceReading { try await reading("harness-device") }

  func harnessBool(_ name: String) async throws -> Bool {
    guard case .bool(let answer) = try await harness(name) else { throw SideError(.broken, "\(name): no answer") }
    return answer
  }
}
