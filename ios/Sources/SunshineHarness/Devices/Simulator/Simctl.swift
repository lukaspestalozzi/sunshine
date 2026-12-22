import Foundation
import SunshineAgent

/// `xcrun simctl` for one simulator, each call with a limit in real time. A call that fails throws
/// with the command and what it wrote.
struct Simctl: Sendable {
  /// The program with its first arguments; a test gives its own.
  var tool = ["/usr/bin/xcrun", "simctl"]
  var udid: String
  var prefix: [String] = []

  /// `simctl <command> <options> <udid> <arguments>`.
  @discardableResult
  func run(
    _ command: String, options: [String] = [], _ arguments: [String] = [], seconds: Double = 60
  ) async throws -> Data {
    let line = tool + [command] + options + [udid] + arguments
    return try await blocking { try Self.execute(line, seconds: seconds) }
  }

  /// Runs another program of the Mac, such as `plutil`; `prefix` is what a test puts before it.
  func program(_ line: [String], seconds: Double = 60) async throws -> Data {
    let line = prefix + line
    return try await blocking { try Self.execute(line, seconds: seconds) }
  }

  private static func execute(_ line: [String], seconds: Double) throws -> Data {
    #if os(Linux) || os(macOS)
      // Files, not pipes: a full pipe would hold up a program that nobody reads yet.
      let folder = FileManager.default.temporaryDirectory.appending(path: "sunshine-\(UUID().uuidString)")
      try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
      defer { try? FileManager.default.removeItem(at: folder) }
      let files = ["out", "error"].map { folder.appending(path: $0) }
      for file in files { try Data().write(to: file) }
      let process = Process()
      process.executableURL = URL(fileURLWithPath: line[0])
      process.arguments = Array(line.dropFirst())
      process.standardInput = FileHandle.nullDevice
      process.standardOutput = try FileHandle(forWritingTo: files[0])
      process.standardError = try FileHandle(forWritingTo: files[1])
      let ended = DispatchSemaphore(value: 0)
      process.terminationHandler = { _ in ended.signal() }
      try process.run()
      let command = line.joined(separator: " ")
      guard ended.wait(timeout: .now() + seconds) == .success else {
        process.terminate()
        throw SideError(.broken, "`\(command)` did not end within \(Int(seconds)) s")
      }
      let out = try Data(contentsOf: files[0])
      guard process.terminationStatus == 0 else {
        let error = String(decoding: try Data(contentsOf: files[1]), as: UTF8.self)
        throw SideError(.broken, "`\(command)` ended with \(process.terminationStatus): \(error)")
      }
      return out
    #else
      throw SideError(.notOnThisDevice, "a program of the Mac")
    #endif
  }
}
