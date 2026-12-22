import Foundation
import SunshineAgent
import SunshineCore
import Synchronization
import Testing

@testable import SunshineHarness

/// The simulator's device against a program in place of `simctl` and ends of sockets in place of the
/// app and Hands. That the real ones behave so, only the self-test on macOS shows.
private final class FakePhone: Sendable {
  let folder: URL
  let settings: SimulatorSettings
  let hands: HandsClient
  let link = SimulatorSide()
  let process: SimulatorProcess
  let system: SimulatorSystem
  let simctl: Simctl
  /// The commands that Hands got.
  let commands = Mutex<[HandsCommand]>([])
  private let handsPort: UInt16
  private let appPort: UInt16
  let isInFront = Mutex(true)

  init(isStub: Bool = false, limit: Double = 5) throws {
    folder = FileManager.default.temporaryDirectory.appending(path: "sunshine-phone-\(UUID().uuidString)")
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let script = folder.appending(path: "simctl")
    let text = """
      #!/bin/sh
      echo "$@" >> "$(dirname "$0")/calls"
      [ "$1" != broken ] || { echo "no such device" >&2; exit 149; }
      [ "$1" != slow ] || sleep 5
      echo done
      """
    try Data(text.utf8).write(to: script)
    try FileManager.default.setAttributes([.posixPermissions: 0o755], ofItemAtPath: script.path)
    simctl = Simctl(tool: ["/bin/sh", script.path], udid: "U1")
    let forHands = try ListeningSocket()
    let forApp = try ListeningSocket()
    (handsPort, appPort) = (forHands.port, forApp.port)
    settings = SimulatorSettings(
      udid: "U1", runtime: "iOS 27.1", type: "iPhone 17", bundle: "com.sunshine.app", width: 402, height: 874,
      handsPort: forHands.port, isStub: isStub)
    hands = HandsClient(forHands, bundle: settings.bundle, connectSeconds: limit, answerSeconds: 1)
    process = SimulatorProcess(settings, simctl: simctl, hands: hands, link: link, listener: forApp, limit: limit)
    system = SimulatorSystem(
      settings: settings, simctl: simctl, hands: hands, side: link, process: process,
      screen: SimulatorScreen(hands: hands, side: link, simctl: simctl), seconds: 1)
  }

  deinit { try? FileManager.default.removeItem(at: folder) }

  func calls() throws -> [String] {
    String(decoding: try Data(contentsOf: folder.appending(path: "calls")), as: UTF8.self)
      .split(separator: "\n").map(String.init)
  }

  /// The app connects, greets and answers what the harness app answers.
  func appConnects() throws -> LinkServer {
    let server = LinkServer(try StreamSocket.connect(port: appPort))
    server.serve { [self] request in
      switch request {
      case .hello: .hello(processID: 7)
      case .read(.other(name: "harness-front", values: _)): .answer(.bool(isInFront.withLock { $0 }))
      case .read(.other(name: "harness-background", values: _)): .answer(.bool(!isInFront.withLock { $0 }))
      default: .done
      }
    }
    return server
  }

  /// Hands connects and answers each command by `answer`, until it gives nil: then Hands ends.
  func handsConnects(_ answer: @escaping @Sendable (HandsCommand) -> HandsAnswer?) throws {
    let socket = try StreamSocket.connect(port: handsPort)
    let thread = Thread { [self] in
      try? Self.write(HandsAnswer(hello: "hands"), socket)
      while let head = try? socket.read(4) {
        let count = head.reduce(0) { $0 << 8 | Int($1) }
        guard let json = try? socket.read(count),
          let command = try? JSONDecoder().decode(HandsCommand.self, from: json)
        else { break }
        commands.withLock { $0.append(command) }
        guard var given = answer(command) else { break }
        given.id = command.id
        guard (try? Self.write(given, socket)) != nil else { break }
      }
      socket.shutDown()
    }
    thread.start()
  }

  private static func write(_ answer: HandsAnswer, _ socket: StreamSocket) throws {
    let json = try JSONEncoder().encode(answer)
    try socket.write(HandsClient.length(json.count) + json)
  }
}

@Suite("The simulator's device", .timeLimit(.minutes(1)))
struct SimulatorTests {
  @Test("simctl gets the command and the simulator, and a call that fails says what it wrote")
  func simctl() async throws {
    let phone = try FakePhone()
    #expect(try await phone.simctl.run("io", ["screenshot"]) == Data("done\n".utf8))
    #expect(try phone.calls() == ["io U1 screenshot"])
    let error = await #expect(throws: SideError.self) { try await phone.simctl.run("broken") }
    #expect(error?.description.contains("broken U1` ended with 149: no such device") == true)
    let late = await #expect(throws: SideError.self) { try await phone.simctl.run("slow", seconds: 0.2) }
    #expect(late?.description.contains("did not end within") == true)
  }

  @Test("Hands gets the app's name with each command, and its refusal is the step's error")
  func hands() async throws {
    let phone = try FakePhone()
    try phone.handsConnects { $0.command == "tap" ? HandsAnswer(error: "no such place") : HandsAnswer(ms: 4) }
    #expect(try await phone.hands.send(HandsCommand("ping")).ms == 4)
    let error = await #expect(throws: SideError.self) { try await phone.hands.send(HandsCommand("tap")) }
    #expect(error?.description == "Hands, tap: no such place")
    #expect(phone.commands.withLock { $0.map(\.bundle) } == ["com.sunshine.app", "com.sunshine.app"])
    #expect(phone.commands.withLock { $0.map(\.id) } == [1, 2])
  }

  @Test("the command that Hands ends in fails, and the next one waits for a new Hands")
  func handsEnds() async throws {
    let phone = try FakePhone()
    try phone.handsConnects { _ in nil }
    let error = await #expect(throws: SideError.self) { try await phone.hands.send(HandsCommand("home")) }
    #expect(error?.description.contains("Hands ended in the command home") == true)
    try phone.handsConnects { _ in HandsAnswer(ms: 1) }
    #expect(try await phone.hands.send(HandsCommand("home")).ms == 1)
  }

  @Test("a command without an answer ends at its limit")
  func handsHangs() async throws {
    let phone = try FakePhone()
    try phone.handsConnects { _ in
      Thread.sleep(forTimeInterval: 2)
      return nil
    }
    await #expect(throws: SideError.self) { try await phone.hands.send(HandsCommand("snapshot")) }
  }

  @Test("Hands' absence is an error, not a wait without an end")
  func noHands() async throws {
    let phone = try FakePhone(limit: 0.3)
    let error = await #expect(throws: SideError.self) { try await phone.hands.send(HandsCommand("ping")) }
    #expect(error?.description == "Hands did not connect within 0 s")
    await #expect(throws: SideError.self) { try await phone.hands.send(HandsCommand("ping")) }
    let third = await #expect(throws: SideError.self) { try await phone.hands.send(HandsCommand("ping")) }
    #expect(third?.description == "Hands is gone for good")
  }

  @Test("the first start is simctl's with the port and without a saved state")
  func firstStart() async throws {
    let phone = try FakePhone(isStub: true)
    try phone.handsConnects { _ in HandsAnswer(ms: 1) }
    #expect(await !phone.process.isRunning)
    let app = try phone.appConnects()
    try await phone.process.start()
    #expect(await phone.process.isRunning)
    let call = try #require(try phone.calls().first)
    #expect(call.hasPrefix("launch --terminate-running-process U1 com.sunshine.app --port "))
    #expect(call.hasSuffix(" --discard-restoration --stub"))
    app.close()
    // The process has gone: a message says so, and the next start makes a new one.
    await #expect(throws: LinkError.self) { try await phone.link.idle(limitMs: 1) }
    #expect(await !phone.process.isRunning)
  }

  @Test("after the system's end the app starts from the icon, after the user's by simctl")
  func startsAnew() async throws {
    let phone = try FakePhone()
    try phone.handsConnects { command in
      // The icon lies on the second page.
      var answer = HandsAnswer(ms: 1)
      if command.command == "look" {
        answer.exists = true
        answer.hittable = phone.commands.withLock { $0.contains { $0.command == "swipe" } }
      }
      return answer
    }
    let first = try phone.appConnects()
    try await phone.process.start()
    try await phone.process.end(.killed)
    #expect(await !phone.process.isRunning)
    let second = try phone.appConnects()
    try await phone.process.start()
    #expect(
      phone.commands.withLock { $0.map(\.command) } == ["ping", "ping", "home", "look", "swipe", "look", "touch"])
    #expect(try phone.calls().map { $0.prefix(9) } == ["launch --", "terminate"])
    try await phone.process.end(.closedByUser)
    let third = try phone.appConnects()
    try await phone.process.start()
    #expect(try phone.calls().last?.contains("--discard-restoration") == true)
    withExtendedLifetime((first, second, third)) {}
  }

  @Test("an app that does not connect is an error")
  func noApp() async throws {
    let phone = try FakePhone(limit: 0.3)
    try phone.handsConnects { _ in HandsAnswer(ms: 1) }
    let error = await #expect(throws: SideError.self) { try await phone.process.start() }
    #expect(error?.description.contains("did not connect") == true)
    await #expect(throws: SideError.self) { try await phone.process.start() }
    let third = await #expect(throws: SideError.self) { try await phone.process.start() }
    #expect(third?.description.contains("does not start") == true)
    #expect(try phone.calls().filter { $0.hasPrefix("launch") }.count == 2)
  }

  @Test("the app leaves the front by the Home button and comes back, each until the scene says so")
  func leaves() async throws {
    let phone = try FakePhone()
    try phone.handsConnects { command in
      if command.command == "home" { phone.isInFront.withLock { $0 = false } }
      return HandsAnswer(ms: 1)
    }
    let app = try phone.appConnects()
    try await phone.process.start()
    #expect(try await phone.system.appIsInFront())
    try await phone.system.leaveApp()
    #expect(try await !phone.system.appIsInFront())
    // This Hands does not bring it back.
    let error = await #expect(throws: SideError.self) { try await phone.system.returnToApp() }
    #expect(error?.description.contains("did not come back") == true)
    withExtendedLifetime(app) {}
  }

  @Test("the untagged scenarios run on the iPhone 17, the window of another device is refused")
  func windows() async throws {
    let system = try FakePhone().system
    try await system.prepare(window: .standard)
    try await system.prepare(window: .device(width: 402, height: 874))
    let error = await #expect(throws: SideError.self) {
      try await system.prepare(window: .device(width: 820, height: 1180))
    }
    #expect(error?.kind == .notOnThisDevice && error?.description == "iPhone 17 has no window of 820 x 1180")
  }

  @Test("the accessibility tree becomes the harness's elements")
  func elements() throws {
    func e(
      _ type: String, _ id: String, _ label: String, _ value: String = "", placeholder: String = "", in parent: Int
    )
      -> HandsElement
    {
      HandsElement(
        type: type, identifier: id, label: label, value: value, placeholder: placeholder, frame: [1, 2, 30, 40],
        enabled: true, selected: false, focus: false, parent: parent)
    }
    let all = SimulatorScreen.snapshots([
      e("application", "", "Sunshine", in: -1), e("other", "page", "", in: 0), e("switch", "dark", "Dark", "1", in: 1),
      e("field", "search", "Search", "Place", placeholder: "Place", in: 1), e("text", "title", "Map", in: 1),
      e("77", "", "", in: 0),
    ])
    #expect(all.map(\.role) == ["window", "group", "switch", "text field", "text", "group"])
    #expect(all[0].children == [1, 5] && all[1].children == [2, 3, 4])
    #expect(all[2].isOn == true && all[1].isOn == nil)
    #expect(all[3].text == "Place" && all[3].value.isEmpty)
    #expect(
      all[4].text == "Map" && all[4].id == "title" && all[4].frame == ScreenRect(x: 1, y: 2, width: 30, height: 40))
  }

  @Test("a finger's path becomes XCTest's drag, with a hold where it rests")
  func drags() throws {
    let fling = try SimulatorTouch.drag([.init(x: 10, y: 20, ms: 0), .init(x: 110, y: 20, ms: 200)])
    #expect(fling.press == 0 && fling.speed == 500 && fling.hold == 0 && fling.toX == 110)
    let resting = try SimulatorTouch.drag([
      .init(x: 0, y: 0, ms: 0), .init(x: 0, y: 0, ms: 50), .init(x: 0, y: 50, ms: 150), .init(x: 0, y: 100, ms: 250),
      .init(x: 0, y: 100, ms: 400),
    ])
    #expect(resting.press == 0.05 && resting.speed == 500)
    #expect(abs((resting.hold ?? 0) - 0.15) < 1e-9)
    #expect(throws: SideError.self) {
      try SimulatorTouch.drag([.init(x: 0, y: 0, ms: 0), .init(x: 50, y: 50, ms: 9), .init(x: 0, y: 100, ms: 20)])
    }
    #expect(throws: SideError.self) { try SimulatorTouch.drag([.init(x: 0, y: 0, ms: 0), .init(x: 0, y: 0, ms: 9)]) }
  }

  @Test("the installed app is read from its Info.plist")
  func installed() throws {
    let json =
      #"{"CFBundleIdentifier": "a.b", "CFBundleDisplayName": "S", "CFBundleShortVersionString": "0.1.0", "MinimumOSVersion": "26.0"}"#
    let app = try SimulatorSystem.app(infoJSON: Data(json.utf8))
    #expect(app.bundleIdentifier == "a.b" && app.name == "S" && app.version == "0.1.0" && app.lowestSystem == "26.0")
    #expect(app.declaredKeys.first == "CFBundleDisplayName")
  }

  @Test("a part of the scenarios comes from a file, and a name that no scenario has is an error")
  func partOfTheWhole() throws {
    let features = [
      try Gherkin.read("Feature: f\n@ios\nScenario: a\nGiven x\n@ios\nScenario: b\nGiven x", file: "f.feature")
    ]
    let file = NSTemporaryDirectory() + "sunshine-list-\(UUID().uuidString)"
    defer { try? FileManager.default.removeItem(atPath: file) }
    try Data("# why\nf: b\n".utf8).write(to: URL(fileURLWithPath: file))
    let options = try RunOptions(["--scenarios", file, "--part", "process"])
    let weights = Weights(standard: 1, scenarios: [:])
    #expect(try Selection.scenarios(of: features, options, weights: weights).map(\.name) == ["b"])
    #expect(options.isWhole && options.part == "process")
    try Data("f: c\n".utf8).write(to: URL(fileURLWithPath: file))
    #expect(throws: StepError.self) { try Selection.scenarios(of: features, options, weights: weights) }
  }
}
