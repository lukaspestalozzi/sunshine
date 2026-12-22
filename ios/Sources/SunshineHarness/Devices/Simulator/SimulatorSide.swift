import Foundation
import SunshineAgent
import Synchronization

/// The agent in the app's process, over the connection of the process that runs now.
final class SimulatorSide: Side {
  private let link = Mutex<LinkSide?>(nil)

  /// Whether a process is connected, as far as the last message has shown.
  var isOpen: Bool { link.withLock { $0 != nil } }

  func open(_ side: LinkSide) { link.withLock { $0 = side } }

  func close() {
    link.withLock {
      $0?.close()
      $0 = nil
    }
  }

  func send(_ r: SideRequest) async throws -> SideResponse {
    guard let side = link.withLock({ $0 }) else { throw LinkError.closed }
    do {
      return try await side.send(r)
    } catch let error as LinkError {
      // The process has gone, or its messages are out of step: the next start makes a new one.
      close()
      throw error
    }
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
