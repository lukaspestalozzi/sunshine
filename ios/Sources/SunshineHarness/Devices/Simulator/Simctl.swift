import Foundation
import SunshineAgent
import SunshinePlatform

/// What a scenario's time went to, by command: how often and how long (`Device.spent`).
final class Spending: Sendable {
  private struct Entry: Sendable {
    var name: String
    var count = 0
    var ms = 0.0
  }
  private let entries = Guarded<[Entry]>([])

  func add(_ name: String, since: ContinuousClock.Instant) {
    let d = since.duration(to: .now).components
    let ms = Double(d.seconds) * 1000 + Double(d.attoseconds) / 1e15
    entries.with { all in
      let i = all.firstIndex { $0.name == name } ?? all.count
      if i == all.count { all.append(Entry(name: name)) }
      all[i].count += 1
      all[i].ms += ms
    }
  }

  /// The commands with their number and their ms, the dearest first, and none of them any more.
  func take() -> String {
    let all = entries.with { all -> [Entry] in
      defer { all = [] }
      return all
    }
    return all.sorted { $0.ms > $1.ms }.map { "\($0.name) \($0.count)x \(Int($0.ms.rounded()))" }
      .joined(separator: ", ")
  }
}

/// `xcrun simctl` for one simulator, each call with a limit in real time. A call that fails throws
/// with the command and what it wrote.
struct Simctl: Sendable {
  /// The program with its first arguments; a test gives its own.
  var tool = ["/usr/bin/xcrun", "simctl"]
  var udid: String
  var prefix: [String] = []
  var spending: Spending?
  var still: Stillness?

  /// `simctl <command> <options> <udid> <arguments>`.
  @discardableResult
  func run(
    _ command: String, options: [String] = [], _ arguments: [String] = [], seconds: Double = 60
  ) async throws -> Data {
    if !Stillness.reads.contains(command) { still?.changed() }
    let line = tool + [command] + options + [udid] + arguments
    let since = ContinuousClock.now
    defer { spending?.add("simctl \(command)", since: since) }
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
