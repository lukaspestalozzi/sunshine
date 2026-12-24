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
  let still: Stillness?
  let link: SimulatorSide
  let process: SimulatorProcess
  let system: SimulatorSystem
  let simctl: Simctl
  /// The commands that Hands got.
  let commands = Mutex<[HandsCommand]>([])
  /// What the harness app says of the device; `device()` adds what `simctl` and Hands have changed.
  let told = Mutex(DeviceReading())
  /// How often the driver has read it.
  let reads = Mutex(0)
  let elements = Mutex(ScreenReading())
  let files = Mutex<[FileReading]>([])
  let scene = Mutex(SceneReading())
  let typed = Mutex(TypedReading())
  /// How long a finger of Hands takes to the app; nil: it never comes.
  let touchTravel = Mutex<Double?>(0)
  /// How many of the next touches do not come.
  let lostTouches = Mutex(0)
  /// The lost touches come with the next one after all.
  let isLateWithNext = Mutex(false)
  private let lifted = Mutex(0)
  private let late = Mutex(0)
  /// How many resets of the access the app does not hear of.
  let deafToResets = Mutex(0)
  /// The property list of the app's settings, as the system's defaults have it.
  let settingsList = Mutex(Data())
  /// The harness app's own commands and the seam's, by name and values.
  let asked = Mutex<[String]>([])
  private let handsPort: UInt16
  private let appPort: UInt16
  let isInFront = Mutex(true)
  let editsText = Mutex(false)

  /// How often the harness app was asked for a wait, and with which `isLast`; whether it says that it worked.
  let waits = Mutex<[Bool]>([])
  let works = Mutex(false)

  /// `remembers`: the driver knows whether the screen can have changed, as with a real simulator.
  init(
    isStub: Bool = false, limit: Double = 5, type: String = "iPhone 17", width: Double = 402, height: Double = 874,
    remembers: Bool = false, crashSeconds: Double = 0
  ) throws {
    still = remembers ? Stillness() : nil
    link = SimulatorSide(still: still)
    folder = FileManager.default.temporaryDirectory.appending(path: "sunshine-phone-\(UUID().uuidString)")
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let script = folder.appending(path: "simctl")
    let text = """
      here="$(dirname "$0")"
      echo "$@" >> "$here/calls"
      case "$*" in
        broken*) echo "no such device" >&2; exit 149 ;;
        terminate*) [ ! -f "$here/hangs" ] || { echo "Simulator device failed to terminate" >&2; exit 3; } ;;
        shutdown*) rm -f "$here/hangs" ;;
        slow*) sleep 5 ;;
        "get_app_container U1 com.sunshine.app data") echo "$here/Containers/Data/Application/A"; exit ;;
        "get_app_container U1 com.sunshine.app app") echo "$here/installed.app"; exit ;;
        "ui U1 appearance") grep "^ui U1 appearance ." "$here/calls" | tail -n 1; exit ;;
        install*) rm -rf "$here/installed.app"; cp -R "$3" "$here/installed.app" ;;
      esac
      echo done
      """
    try Data(text.utf8).write(to: script)
    // `plutil` over a file that is JSON already.
    let plutil = """
      case "$2" in
        -convert) cat "$6" ;;
        -replace) echo "{\\"CFBundleVersion\\": \\"$5\\"}" > "$6" ;;
      esac
      """
    try Data(plutil.utf8).write(to: folder.appending(path: "plutil"))
    for app in ["built/Sunshine.app", "installed.app"] {
      let app = folder.appending(path: app)
      try FileManager.default.createDirectory(at: app, withIntermediateDirectories: true)
      try Data(#"{"CFBundleVersion": "100"}"#.utf8).write(to: app.appending(path: "Info.plist"))
    }
    simctl = Simctl(
      tool: ["/bin/sh", script.path], udid: "U1", prefix: ["/bin/sh", folder.appending(path: "plutil").path],
      still: still)
    let forHands = try ListeningSocket()
    let forApp = try ListeningSocket()
    (handsPort, appPort) = (forHands.port, forApp.port)
    settings = SimulatorSettings(
      udid: "U1", runtime: "iOS 27.1", type: type, bundle: "com.sunshine.app", width: width, height: height,
      handsPort: forHands.port, isStub: isStub, app: folder.appending(path: "built/Sunshine.app").path)
    told.withLock {
      $0.screen = ScreenRect(x: 0, y: 0, width: width, height: height)
      $0.window = $0.screen
    }
    hands = HandsClient(forHands, bundle: settings.bundle, connectSeconds: limit, answerSeconds: 1, still: still)
    process = SimulatorProcess(
      settings, simctl: simctl, hands: hands, link: link, listener: forApp, limit: limit, crashSeconds: crashSeconds)
    system = SimulatorSystem(
      settings: settings, simctl: simctl, hands: hands, side: link, process: process,
      screen: SimulatorScreen(
        hands: hands, side: link, simctl: simctl, origin: WindowOrigin(ScreenPoint(x: 0, y: 0)), still: still),
      seconds: 1)
  }

  var touch: SimulatorTouch { SimulatorTouch(hands: hands, side: link, screen: system.screen) }

  private func device() -> DeviceReading {
    var reading = told.withLock { $0 }
    reads.withLock { $0 += 1 }
    for call in (try? calls()) ?? [] {
      if let size = SimulatorSystem.textSizes.first(where: { call == "ui U1 content_size \($0.name)" }) {
        reading.textSize = size.category
      }
      if call.contains("ReduceMotionEnabled") { reading.reduceMotion = call.hasSuffix("true") }
    }
    return reading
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
      case .idle(_, let isLast): idle(isLast)
      case .setTime: .due(DueReport(fired: 0))
      case .read(.other(name: "harness-front", values: _)): .answer(.bool(isInFront.withLock { $0 }))
      case .read(.other(name: "harness-background", values: _)): .answer(.bool(!isInFront.withLock { $0 }))
      case .read(.other(name: "harness-window", values: _)):
        .answer(.texts(["402", "874", "62", "34", "0", "0", "3"]))
      case .read(.other(name: "harness-device", values: _)): Self.json(device())
      case .read(.other(name: "harness-elements", values: _)): Self.json(elements.withLock { $0 })
      case .read(.other(name: "harness-scene", values: _)): Self.json(sceneNow())
      case .read(.other(name: "harness-typed", values: _)): Self.json(typed.withLock { $0 })
      case .read(.other(name: "harness-touches", values: _)): .answer(.texts(["\(lifted.withLock { $0 })"]))
      case .read(.other(name: "harness-location", values: _)): .answer(.bool(hearsOfReset()))
      case .read(.other(name: "harness-settings", values: _)):
        .answer(.texts([settingsList.withLock { $0.base64EncodedString() }]))
      case .read(.other(name: "harness-files", values: _)): Self.json(files.withLock { $0 })
      case .read(.other(name: "harness-edits-text", values: _)): .answer(.bool(editsText.withLock { $0 }))
      case .read(.other(name: "harness-picked-time", values: _)): .answer(.texts([wheels()]))
      case .read(.other(let name, let values)): note(([name] + values).joined(separator: " "))
      case .system(let command): note("\(command)")
      case .touches(let id, let fingers): note("touches \(id) \(fingers.count)")
      default: .done
      }
    }
    return server
  }

  /// The app is in the background after the Home button.
  private func sceneNow() -> SceneReading {
    var reading = scene.withLock { $0 }
    let last = commands.withLock { $0.last { ["home", "activate", "touch"].contains($0.command) } }
    reading.isInBackground = last?.command == "home"
    return reading
  }

  /// The app's container, as the Mac sees it.
  var container: URL { folder.appending(path: "Containers/Data/Application/A/Library") }

  func write(_ data: Data, to name: String) throws {
    let file = container.appending(path: name)
    try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
    try data.write(to: file)
  }

  private func hearsOfReset() -> Bool {
    deafToResets.withLock { left in
      defer { left = max(0, left - 1) }
      return left == 0
    }
  }

  /// A finger of Hands comes to the app after a while.
  private func fingers(of command: HandsCommand) {
    guard ["tap", "drag"].contains(command.command), let travel = touchTravel.withLock({ $0 }) else { return }
    let isLost = lostTouches.withLock { n in
      n -= 1
      return n >= 0
    }
    var count = command.count ?? 1
    if isLost { return late.withLock { $0 = count } }
    if isLateWithNext.withLock({ $0 }) { count += late.withLock { $0 } }
    guard travel > 0 else { return lifted.withLock { $0 += count } }
    DispatchQueue.global().asyncAfter(deadline: .now() + travel) { [self, count] in lifted.withLock { $0 += count } }
  }

  private func idle(_ isLast: Bool) -> SideResponse {
    waits.withLock { $0.append(isLast) }
    return .idle(IdleReport(outcome: .idle, didWork: works.withLock { $0 }))
  }

  private func note(_ text: String) -> SideResponse {
    asked.withLock { $0.append(text) }
    return .answer(.none)
  }

  /// What Hands has turned the two wheels to.
  private func wheels() -> String {
    commands.withLock { commands in
      [0, 1].map { i in commands.last { $0.command == "wheel" && $0.index == i }?.to ?? "" }.joined(separator: ":")
    }
  }

  private static func json(_ reading: some Encodable) -> SideResponse {
    .answer(.texts([String(decoding: (try? JSONEncoder().encode(reading)) ?? Data(), as: UTF8.self)]))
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
        fingers(of: command)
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

  @Test("an app that hangs is an error after the message's limit, and its connection is given up")
  func appHangs() async throws {
    let listener = try ListeningSocket()
    let app = try StreamSocket.connect(port: listener.port)
    let looked = Mutex<[String]>([])
    let side = SimulatorSide(limitMs: 100, hangMs: 20, hangs: { name in looked.withLock { $0.append(name) } })
    side.open(LinkSide(try listener.accept(timeoutMs: 1000)))
    await #expect { try await side.send(.idle(limitMs: 50, isLast: true)) } throws: {
      "\($0)".contains("did not answer idle")
    }
    #expect(!side.isOpen && looked.withLock { $0 } == ["idle"])
    app.shutDown()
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
    #expect(call.hasSuffix(" --discard-restoration --stub -AppleICUForce24HourTime <true/>"))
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

  @Test("a new scenario starts by simctl, also where the last one ended the process and kept its state")
  func startsForAScenario() async throws {
    let phone = try FakePhone()
    try phone.handsConnects { _ in HandsAnswer(ms: 1) }
    let first = try phone.appConnects()
    try await phone.process.start()
    try await phone.process.end(.killed)
    try await phone.system.prepare(window: .standard)
    let second = try phone.appConnects()
    try await phone.process.start()
    #expect(phone.commands.withLock { $0.map(\.command) } == ["ping", "ping"])
    #expect(try phone.calls().map { $0.prefix(9) } == ["launch --", "terminate", "launch --"])
    withExtendedLifetime((first, second)) {}
  }

  @Test("a process from the icon has no arguments, so the next scenario starts another")
  func startsAnewAfterIcon() async throws {
    let phone = try FakePhone()
    try phone.handsConnects { _ in HandsAnswer(ms: 1, exists: true, hittable: true, frame: [27, 90, 64, 64]) }
    let first = try phone.appConnects()
    try await phone.process.start()
    try await phone.process.end(.killed)
    let second = try phone.appConnects()
    try await phone.process.start()
    try await phone.process.beginScenario()
    #expect(await !phone.process.isRunning)
    let third = try phone.appConnects()
    try await phone.process.start()
    #expect(try phone.calls().last?.contains("-AppleICUForce24HourTime <true/>") == true)
    // The process with the arguments stays.
    try await phone.process.beginScenario()
    #expect(await phone.process.isRunning)
    withExtendedLifetime((first, second, third)) {}
  }

  @Test("an app that does not start from its icon is an error that says where the taps went, and no more after two")
  func noAppFromIcon() async throws {
    let phone = try FakePhone(limit: 0.3)
    try phone.handsConnects { _ in HandsAnswer(ms: 1, number: 1, exists: true, hittable: true, frame: [27, 90, 64, 64])
    }
    let app = try phone.appConnects()
    try await phone.process.start()
    for _ in 0..<2 {
      try await phone.process.end(.killed)
      let error = await #expect(throws: SideError.self) { try await phone.process.start() }
      #expect(error?.description.contains("tapped at 27 90 64 64, state 1; 27 90 64 64, state 1; ") == true)
    }
    let third = await #expect(throws: SideError.self) { try await phone.process.start() }
    #expect(third?.description.contains("does not start from its icon") == true)
    // The next scenario is not without an app for it.
    try await phone.process.beginScenario()
    let next = try phone.appConnects()
    try await phone.process.start()
    #expect(await phone.process.isRunning)
    withExtendedLifetime((app, next)) {}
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

  @Test("an app that a step has sent to the background is closed at once")
  func endsBehind() async throws {
    let phone = try FakePhone(crashSeconds: 100)
    try phone.handsConnects { command in
      if command.command == "home" { phone.isInFront.withLock { $0 = false } }
      return HandsAnswer(ms: 1)
    }
    let app = try phone.appConnects()
    try await phone.process.start()
    try await phone.system.leaveApp()
    let begin = ContinuousClock.now
    try await phone.process.end(.closedByUser)
    #expect(begin.duration(to: .now) < .seconds(50))
    withExtendedLifetime(app) {}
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
      e("77", "", "", in: 0), e("button", "now", "Now", in: 5), e("text", "", "Now", in: 6),
      e("text", "x", "Now", in: 6),
    ])
    #expect(all.map(\.role) == ["window", "group", "switch", "text field", "text", "group", "button", "text", "text"])
    // The label that XCTest shows inside a button is the button's own text.
    #expect(all[6].text == "Now" && all[7].text.isEmpty && all[8].text == "Now")
    #expect(all[0].children == [1, 5] && all[1].children == [2, 3, 4])
    #expect(all[2].isOn == true && all[1].isOn == nil)
    #expect(all[3].text == "Place" && all[3].value.isEmpty)
    #expect(
      all[4].text == "Map" && all[4].id == "title" && all[4].frame == ScreenRect(x: 1, y: 2, width: 30, height: 40))
  }

  @Test("on a turned device the keyboard stands at the bottom, where it is, and covers what it covers")
  func turnedKeyboard() throws {
    func e(_ type: String, _ id: String, _ frame: [Double], in parent: Int) -> HandsElement {
      HandsElement(
        type: type, identifier: id, label: "", value: "", placeholder: "", frame: frame, enabled: true,
        selected: false, focus: false, parent: parent)
    }
    // As XCTest gave them on the small iPhone in landscape.
    let all = SimulatorScreen.snapshots([
      e("application", "", [0, 0, 667, 375], in: -1), e("field", "search-field", [80, 17, 579, 22.5], in: 0),
      e("button", "low", [80, 180, 60, 40], in: 0), e("other", "SystemInputAssistantView", [162, 0, 44, 667], in: 0),
      e("keyboard", "", [0, 0, 162, 667], in: 0), e("button", "q", [120, 70, 40, 50], in: 4),
    ])
    #expect(all[3].frame == ScreenRect(x: 0, y: 169, width: 667, height: 44))
    #expect(all[4].frame == ScreenRect(x: 0, y: 213, width: 667, height: 162))
    #expect(all[5].frame == ScreenRect(x: 70, y: 215, width: 50, height: 40))
    #expect(Snapshot(all).hiddenPart(of: 1, placed: nil) == nil)
    #expect(Snapshot(all).hiddenPart(of: 2, placed: nil) == "#SystemInputAssistantView lies over it")
    // An upright keyboard stays where XCTest has it.
    let upright = SimulatorScreen.snapshots([
      e("application", "", [0, 0, 375, 667], in: -1), e("keyboard", "", [0, 451, 375, 216], in: 0),
      e("button", "q", [3, 460, 32, 42], in: 1),
    ])
    #expect(upright[1].frame == ScreenRect(x: 0, y: 451, width: 375, height: 216))
    #expect(upright[2].frame == ScreenRect(x: 3, y: 460, width: 32, height: 42))
  }

  @Test("what an element is drawn of does not stand on the screen a second time")
  func drawnOf() throws {
    func e(_ type: String, _ id: String, _ label: String, in parent: Int) -> HandsElement {
      HandsElement(
        type: type, identifier: id, label: label, value: "", placeholder: "", frame: [0, 0, 90, 30], enabled: true,
        selected: false, focus: false, parent: parent)
    }
    var all = SimulatorScreen.snapshots([
      e("application", "", "Sunshine", in: -1), e("button", "resolution", "Shade resolution Normal", in: 0),
      e("text", "", "Shade resolution", in: 1), e("text", "", "Normal", in: 1), e("text", "", "New", in: 1),
      e("other", "badge", "Sun", in: 0), e("text", "", "Shade", in: 5), e("text", "", "Sun", in: 5),
      e("other", "panel", "Sun", in: 0), e("text", "", "Night", in: 8),
      e("button", "details", "Show details", in: 0), e("text", "", "Details", in: 10),
    ])
    var reading = ScreenReading()
    reading.items = ["badge", "panel"].map { id in
      var item = ScreenReading.Item(id: id, frame: ScreenRect(x: 0, y: 0, width: 90, height: 30))
      item.declaredRole = "text"
      return item
    }
    SimulatorScreen.add(reading, to: &all)
    let screen = Snapshot(all)
    #expect(screen.visibleText(1) == "Shade resolution Normal New")
    #expect(all[5].role == "text" && screen.visibleText(5) == "Sun")
    // Its name is written nowhere in it: it stays as XCTest gives it.
    #expect(all[8].role == "group" && screen.visibleText(8) == "Night")
    // Round 8: the name is what VoiceOver says, the text what stands there.
    #expect(all[10].name == "Show details" && screen.visibleText(10) == "Details")
  }

  @Test("a line has the links that the app declares in it, also where XCTest hangs them on another view")
  func links() throws {
    func e(_ type: String, _ id: String, _ label: String, x: Double, in parent: Int) -> HandsElement {
      HandsElement(
        type: type, identifier: id, label: label, value: "", placeholder: "", frame: [x, 10, 40, 30], enabled: true,
        selected: false, focus: false, parent: parent)
    }
    var all = SimulatorScreen.snapshots([
      e("application", "", "Sunshine", x: 0, in: -1), e("other", "", "", x: 0, in: 0),
      e("text", "line", "By", x: 0, in: 1), e("button", "", "CC-BY", x: 50, in: 1),
      e("button", "", "CC-BY", x: 300, in: 0), e("text", "own", "By", x: 0, in: 0), e("link", "", "ODbL", x: 90, in: 5),
    ])
    var reading = ScreenReading()
    reading.items = [
      .init(id: "line", frame: ScreenRect(x: 0, y: 10, width: 40, height: 30)),
      .init(id: "own", frame: ScreenRect(x: 0, y: 10, width: 40, height: 30)),
    ]
    reading.items[0].links = [.init(text: "CC-BY", frame: ScreenRect(x: 50, y: 10, width: 40, height: 30))]
    reading.items[1].links = [.init(text: "ODbL", frame: ScreenRect(x: 91, y: 10, width: 40, height: 30))]
    SimulatorScreen.add(reading, to: &all)
    #expect(all[2].links == [.init(text: "CC-BY", frame: ScreenRect(x: 50, y: 10, width: 40, height: 30))])
    #expect(all[3].role == "link" && all[4].role == "button")
    #expect(all[5].links == [.init(text: "ODbL", frame: ScreenRect(x: 90, y: 10, width: 40, height: 30))])
  }

  /// As `LinkTextView` gives them: a view without a name holds the line and, beside it, its links.
  @Test("a link beside its line belongs to the line, and its text is there once")
  func linksBeside() throws {
    func e(_ type: String, _ id: String, _ label: String, _ frame: [Double], in parent: Int) -> HandsElement {
      HandsElement(
        type: type, identifier: id, label: label, value: "", placeholder: "", frame: frame, enabled: true,
        selected: false, focus: false, parent: parent)
    }
    var all = SimulatorScreen.snapshots([
      e("application", "", "Sunshine", [0, 0, 400, 800], in: -1), e("other", "card", "", [0, 0, 400, 80], in: 0),
      e("other", "", "", [0, 7, 400, 24], in: 1), e("text", "line", "By Photon, OSM", [0, 10, 200, 18], in: 2),
      e("link", "", "Photon", [20, 7, 60, 24], in: 2), e("link", "", "OSM", [90, 7, 40, 24], in: 2),
    ])
    var reading = ScreenReading()
    reading.items = [.init(id: "line", frame: ScreenRect(x: 0, y: 10, width: 200, height: 18))]
    reading.items[0].links = [
      .init(text: "Photon", frame: ScreenRect(x: 20, y: 7, width: 60, height: 24)),
      .init(text: "OSM", frame: ScreenRect(x: 90, y: 7, width: 40, height: 24)),
    ]
    SimulatorScreen.add(reading, to: &all)
    let screen = Snapshot(all)
    #expect(screen.visibleText(1) == "By Photon, OSM" && screen.visibleText(3) == "By Photon, OSM")
    #expect(all[3].links.map(\.text) == ["Photon", "OSM"] && all[3].links.allSatisfy { $0.frame.height == 24 })
    #expect(all[3].children == [4, 5] && all[4].role == "link" && all[5].role == "link")
    // Not also those of the view that holds the line.
    #expect(all[2].links.isEmpty)
  }

  @Test("a screen at rest is read once, and anew after everything that can change it")
  func rest() async throws {
    let phone = try FakePhone(remembers: true)
    try phone.handsConnects { command in
      let window = HandsElement(
        type: "application", identifier: "", label: "", value: "", placeholder: "", frame: [0, 0, 402, 874],
        enabled: true, selected: false, focus: false, parent: -1)
      return command.command == "snapshot" ? HandsAnswer(elements: [window]) : HandsAnswer(ms: 1)
    }
    let app = try phone.appConnects()
    try await phone.process.start()
    let screen = phone.system.screen
    /// How often Hands reads the tree for two snapshots with a wait between them, after `f`.
    func readings(_ f: () async throws -> Void) async throws -> Int {
      try await f()
      let before = phone.commands.withLock { $0.filter { $0.command == "snapshot" }.count }
      for _ in 0..<2 {
        _ = try await phone.link.idle(limitMs: 100)
        _ = try await screen.snapshot()
      }
      return phone.commands.withLock { $0.filter { $0.command == "snapshot" }.count } - before
    }
    #expect(try await readings {} == 1)
    // Only reading: neither the tree nor a display frame is asked for again.
    phone.waits.withLock { $0 = [] }
    #expect(try await readings { _ = try await screen.window() } == 0)
    #expect(phone.waits.withLock { $0 } == [false, false])
    #expect(try await readings { try await phone.touch.tap(ScreenPoint(x: 1, y: 1), count: 1, fingers: 1) } == 1)
    #expect(phone.waits.withLock { $0 } == [false, false, true, false])
    #expect(try await readings { try await phone.link.setTime(Instant(ms: 5)) } == 1)
    #expect(try await readings { try await phone.link.stub("text a b") } == 1)
    #expect(try await readings { try await phone.simctl.run("ui", ["appearance", "dark"]) } == 1)
    let field = ScreenRect(x: 1, y: 2, width: 3, height: 4)
    #expect(try await readings { phone.elements.withLock { $0.focus = field } } == 1)
    // An app that works while it is waited for may draw something each time.
    phone.works.withLock { $0 = true }
    #expect(try await readings {} == 2)
    withExtendedLifetime(app) {}
  }

  @Test("a finger's path becomes XCTest's drag, with a hold where it rests")
  func drags() throws {
    let fling = try #require(try SimulatorTouch.drag([.init(x: 10, y: 20, ms: 0), .init(x: 110, y: 20, ms: 200)]))
    #expect(fling.press == 0 && fling.speed == 500 && fling.hold == 0 && fling.toX == 110)
    let resting = try #require(
      try SimulatorTouch.drag([
        .init(x: 0, y: 0, ms: 0), .init(x: 0, y: 0, ms: 50), .init(x: 0, y: 50, ms: 150), .init(x: 0, y: 100, ms: 250),
        .init(x: 0, y: 100, ms: 400),
      ]))
    #expect(resting.press == 0.05 && resting.speed == 500)
    #expect(abs((resting.hold ?? 0) - 0.15) < 1e-9)
    let bent = [TimedPoint(x: 0, y: 0, ms: 0), TimedPoint(x: 50, y: 50, ms: 9), TimedPoint(x: 0, y: 100, ms: 20)]
    #expect(try SimulatorTouch.drag(bent) == nil)
    #expect(throws: SideError.self) { try SimulatorTouch.drag([.init(x: 0, y: 0, ms: 0), .init(x: 0, y: 0, ms: 9)]) }
  }

  @Test("a path with a bend and a pinch reach the app as samples, on the map or on the tape")
  func samples() async throws {
    func e(_ id: String, _ role: String, _ frame: ScreenRect) -> ElementSnapshot {
      var s = ElementSnapshot()
      (s.id, s.role, s.frame) = (id, role, frame)
      return s
    }
    let screen = [
      e("map", "image", ScreenRect(x: 0, y: 0, width: 400, height: 800)),
      e("time-tape", "adjustable control", ScreenRect(x: 0, y: 700, width: 400, height: 60)),
      e("now-button", "button", ScreenRect(x: 0, y: 700, width: 48, height: 48)),
    ]
    #expect(try SimulatorTouch.door(at: ScreenPoint(x: 100, y: 100), in: screen) == "map")
    #expect(try SimulatorTouch.door(at: ScreenPoint(x: 100, y: 720), in: screen) == "time-tape")
    let error = #expect(throws: SideError.self) {
      try SimulatorTouch.door(at: ScreenPoint(x: 10, y: 710), in: screen)
    }
    #expect(error?.kind == .refused)

    for scale in [0.25, 0.5, 2, 8] {
      let fingers = SimulatorTouch.pinch(about: ScreenPoint(x: 200, y: 300), scale: scale)
      let gaps = zip(fingers[0], fingers[1]).map { $1.x - $0.x }
      #expect(abs(gaps[gaps.count - 1] / gaps[0] - scale) < 1e-9)
      #expect(zip(fingers[0], fingers[1]).allSatisfy { abs(($0.x + $1.x) / 2 - 200) < 1e-9 && $0.y == 300 })
      #expect(gaps.min() ?? 0 >= 20)
    }
    let phone = try FakePhone()
    try phone.handsConnects { _ in HandsAnswer(ms: 1) }
    let app = try phone.appConnects()
    try await phone.process.start()
    try await phone.touch.pinch(about: ScreenPoint(x: 200, y: 300), scale: 2)
    #expect(phone.asked.withLock { $0 } == ["touches map 2"])
    withExtendedLifetime(app) {}
  }

  @Test("the pickers, the text in one change and the keys that XCTest loses")
  func controls() async throws {
    let phone = try FakePhone()
    try phone.handsConnects { _ in HandsAnswer(ms: 1) }
    let app = try phone.appConnects()
    try await phone.process.start()
    try await phone.touch.pick(time: WallTime(hour: 9, minute: 5))
    #expect(phone.commands.withLock { $0.compactMap(\.to) } == ["09", "05"])
    try await phone.touch.pick(date: CivilDate(year: 2026, month: 1, day: 9))
    try await phone.touch.replaceText(with: "46.7, 7.8")
    try await phone.touch.key(.escape)
    try await phone.touch.key(.shiftTab)
    #expect(
      phone.asked.withLock { $0 }
        == ["harness-pick-date 2026.0 1.0 9.0", "harness-replace-text 46.7, 7.8", "harness-key Escape"])
    #expect(phone.commands.withLock { $0.last?.key == "Tab" && $0.last?.shift == true })
    withExtendedLifetime(app) {}
  }

  @Test("what a scenario changes of the device goes back before the next one, and nothing else does")
  func settings() async throws {
    let phone = try FakePhone()
    try phone.handsConnects { _ in HandsAnswer(ms: 1) }
    let app = try phone.appConnects()
    try await phone.process.start()
    #expect(try await phone.system.setTextSize(percent: 310) == 53 / 17 * 100)
    #expect(try await phone.system.setTextSize(percent: 200) == 33 / 17 * 100)
    try await phone.system.set(.darkMode, on: true)
    try await phone.system.set(.reduceMotion, on: true)
    try await phone.system.set(.screenReader, on: true)
    try await phone.system.setLocationAccess(.refusedForGood)
    #expect(phone.asked.withLock { $0 } == ["reduceMotion(true)", "screenReader(true)"])
    let before = try phone.calls().count
    try await phone.system.prepare(window: .standard)
    #expect(
      try phone.calls().dropFirst(before) == [
        "privacy U1 reset location com.sunshine.app", "ui U1 content_size large", "ui U1 appearance light",
        "ui U1 appearance",
        "spawn U1 defaults write com.apple.Accessibility ReduceMotionEnabled -bool false",
        "spawn U1 notifyutil -p com.apple.accessibility.cache.reduce.motion",
      ])
    let after = try phone.calls().count
    try await phone.system.prepare(window: .standard)
    #expect(try phone.calls().count == after)
    withExtendedLifetime(app) {}
  }

  @Test("the language and the clock's form are arguments of the next start")
  func language() async throws {
    let phone = try FakePhone()
    try phone.handsConnects { _ in HandsAnswer(ms: 1) }
    let first = try phone.appConnects()
    try await phone.process.start()
    #expect(try phone.calls().last?.hasSuffix(" -AppleICUForce24HourTime <true/>") == true)
    try await phone.system.setLanguage("German (Switzerland)")
    #expect(await !phone.process.isRunning)
    try await phone.system.set(.twelveHourClock, on: true)
    let second = try phone.appConnects()
    try await phone.process.start()
    let start = "-AppleLanguages (de-CH) -AppleLocale de_CH -AppleICUForce12HourTime <true/>"
    #expect(try phone.calls().last?.hasSuffix(start) == true)
    phone.told.withLock { $0.hasApp = true }
    let late = await #expect(throws: SideError.self) { try await phone.system.setLanguage("French (France)") }
    #expect(late?.kind == .notOnThisDevice)
    try await phone.system.prepare(window: .standard)
    let third = try phone.appConnects()
    try await phone.process.start()
    // As every scenario begins: the region's own form would have 12 hours.
    let usual = try #require(try phone.calls().last)
    #expect(usual.hasSuffix(" -AppleICUForce24HourTime <true/>") && usual.components(separatedBy: "-Apple").count == 2)
    #expect(try SimulatorSystem.languageArguments("English (United States)").last == "en_US")
    #expect(throws: SideError.self) { try SimulatorSystem.languageArguments("Klingon (Kronos)") }
    withExtendedLifetime((first, second, third)) {}
  }

  @Test("the system's question is read and answered, and one that a scenario leaves open is closed")
  func locationQuestion() async throws {
    let phone = try FakePhone()
    try phone.handsConnects { command in
      if command.command == "touch" { phone.told.withLock { $0.asksForLocation = false } }
      func e(_ type: String, _ label: String, _ parent: Int) -> HandsElement {
        HandsElement(
          type: type, identifier: "", label: label, value: "", placeholder: "", frame: [41, 298, 320, 48],
          enabled: true, selected: false, focus: false, parent: parent)
      }
      return HandsAnswer(
        ms: 1, exists: true,
        elements: [
          e("alert", "Allow “Sunshine” to use your location?", -1),
          e("text", "Allow “Sunshine” to use your location?", 0), e("text", "Sunshine shows where you are.", 0),
          e("button", "Allow Once", 0), e("button", "Don’t Allow", 0),
        ])
    }
    let app = try phone.appConnects()
    try await phone.process.start()
    #expect(try await phone.system.locationDialog() == nil)
    await #expect(throws: SideError.self) { try await phone.system.answerLocationDialog(.once) }
    phone.told.withLock { $0.asksForLocation = true }
    let dialog = try #require(try await phone.system.locationDialog())
    #expect(dialog.text == "Sunshine shows where you are." && dialog.offersPreciseAndApproximate)
    try await phone.system.answerLocationDialog(.once)
    phone.told.withLock { $0.asksForLocation = true }
    try await phone.system.prepare(window: .standard)
    let touched = phone.commands.withLock { $0.filter { $0.command == "touch" }.map(\.has) }
    #expect(touched == ["Allow Once", "Don"])
    #expect(try phone.calls().last == "privacy U1 reset location com.sunshine.app")
    withExtendedLifetime(app) {}
  }

  @Test("the app is removed, updated and put back, and its caches are emptied from outside")
  func installations() async throws {
    let phone = try FakePhone()
    try await phone.system.clearData()
    #expect(try phone.calls().map { $0.split(separator: " ")[0] } == ["terminate", "uninstall", "install"])
    try await phone.system.installUpdate()
    let plist = phone.folder.appending(path: "installed.app/Info.plist")
    #expect(try String(contentsOf: plist, encoding: .utf8).contains("101"))
    try await phone.system.prepare(window: .standard)
    #expect(try String(contentsOf: plist, encoding: .utf8).contains("100"))

    let container = phone.folder.appending(path: "Containers/Data/Application/A")
    for name in ["Library/Caches/a", "tmp/b", "Library/Preferences/c"] {
      try FileManager.default.createDirectory(at: container.appending(path: name), withIntermediateDirectories: true)
    }
    try await phone.system.clearCache()
    #expect(try FileManager.default.contentsOfDirectory(atPath: container.appending(path: "tmp").path).isEmpty)
    let left = try FileManager.default.subpathsOfDirectory(atPath: container.appending(path: "Library").path)
    #expect(left.sorted() == ["Caches", "Preferences", "Preferences/c"])
  }

  @Test("after a restart of the device Hands comes anew and the app starts from its icon")
  func restarts() async throws {
    let phone = try FakePhone()
    try phone.handsConnects { _ in HandsAnswer(ms: 1) }
    let first = try phone.appConnects()
    try await phone.process.start()
    // The next Hands, which the restart waits for.
    try phone.handsConnects { _ in HandsAnswer(ms: 1, exists: true, hittable: true) }
    try await phone.process.end(.powerLoss)
    #expect(try phone.calls().suffix(3) == ["terminate U1 com.sunshine.app", "shutdown U1", "bootstatus U1 -b"])
    #expect(phone.commands.withLock { $0.last?.command } == "ping")
    let second = try phone.appConnects()
    try await phone.process.start()
    #expect(phone.commands.withLock { $0.last?.command } == "touch")
    withExtendedLifetime((first, second)) {}
  }

  @Test("a simulator that ends no app any more is restarted: between scenarios nothing fails, in a step the step does")
  func revives() async throws {
    let phone = try FakePhone()
    func hang() throws { try Data().write(to: phone.folder.appending(path: "hangs")) }
    try phone.handsConnects { _ in HandsAnswer(ms: 1) }
    var apps = [try phone.appConnects()]
    try await phone.process.start()
    try hang()
    // The Hands that comes after the restart.
    try phone.handsConnects { _ in HandsAnswer(ms: 1) }
    try await phone.process.end(.discarded)
    #expect(try phone.calls().suffix(3) == ["terminate U1 com.sunshine.app", "shutdown U1", "bootstatus U1 -b"])
    apps.append(try phone.appConnects())
    try await phone.process.start()
    #expect(try phone.calls().last?.contains("--discard-restoration") == true)

    try hang()
    try phone.handsConnects { _ in HandsAnswer(ms: 1) }
    let error = await #expect(throws: SideError.self) { try await phone.process.end(.closedByUser) }
    #expect(error?.description.contains("failed to terminate") == true)
    #expect(await !phone.process.isRunning)
    apps.append(try phone.appConnects())
    try await phone.process.start()

    // A third time it is not worth the minutes.
    try hang()
    await #expect(throws: SideError.self) { try await phone.process.end(.discarded) }
    #expect(try phone.calls().filter { $0.hasPrefix("shutdown") }.count == 2)
    withExtendedLifetime(apps) {}
  }

  @Test("the system gets its time to store the scene before the process ends in the background")
  func storedState() async throws {
    let phone = try FakePhone()
    try phone.handsConnects { _ in HandsAnswer(ms: 1) }
    let app = try phone.appConnects()
    try await phone.process.start()
    phone.told.withLock { $0.savedForMs = SimulatorProcess.storesStateMs - 300 }
    let before = phone.reads.withLock { $0 }
    let clock = ContinuousClock.now
    async let end: Void = phone.process.end(.endedInBackground)
    // From the first reading on it waits, however long the reading took to come.
    while phone.reads.withLock({ $0 }) == before { try await Task.sleep(for: .milliseconds(5)) }
    #expect(try !phone.calls().contains { $0.hasPrefix("terminate") })
    phone.told.withLock { $0.savedForMs = SimulatorProcess.storesStateMs }
    try await end
    #expect(clock.duration(to: .now) >= .milliseconds(300))
    #expect(try phone.calls().last?.hasPrefix("terminate") == true)
    withExtendedLifetime(app) {}
  }

  @Test("a return without its state says what the process gave, what the system had and what came")
  func missingState() async throws {
    let phone = try FakePhone()
    try phone.handsConnects { _ in HandsAnswer(ms: 1, exists: true, hittable: true) }
    let first = try phone.appConnects()
    try await phone.process.start()
    // An end in front, before the system asked for anything, promises no state.
    #expect(try await phone.process.missingState() == nil)
    try await phone.process.end(.killed)
    let second = try phone.appConnects()
    try await phone.process.start()
    #expect(try await phone.process.missingState() == nil)

    phone.told.withLock { $0.savedForMs = SimulatorProcess.storesStateMs }
    let known = "Saved Application State/com.sunshine.app.savedState/KnownSceneSessions/data.data"
    try phone.write(Data("bplist com.sunshine.app.state ...".utf8), to: known)
    try await phone.process.end(.endedInBackground)
    try phone.write(Data("bplist".utf8), to: known)
    let third = try phone.appConnects()
    try await phone.process.start()
    let file = "com.sunshine.app.savedState/KnownSceneSessions/data.data"
    let missing = try await phone.process.missingState()
    #expect(
      missing == "the system asked the process before for nothing; the scene  came with no activity; "
        + "after the end the system had \(file) of 33 bytes with the activity; "
        + "before the start the system had \(file) of 6 bytes without the activity")
    phone.scene.withLock { $0.came = SceneReading.Activity(type: "com.sunshine.app.state", bytes: 9) }
    #expect(try await phone.process.missingState() == nil)
    // After a restart of the device it is the system's decision.
    phone.scene.withLock { $0.came = nil }
    try phone.handsConnects { _ in HandsAnswer(ms: 1, exists: true, hittable: true) }
    try await phone.process.end(.killed)
    try await phone.process.restartDevice()
    #expect(try await phone.process.missingState() == nil)
    withExtendedLifetime((first, second, third)) {}
  }

  @Test("the driver's own end of a process comes after the Home button, an end of the scenario's does not")
  func endsInTheBackground() async throws {
    let phone = try FakePhone()
    try phone.handsConnects { _ in HandsAnswer(ms: 1, exists: true, hittable: true) }
    let first = try phone.appConnects()
    try await phone.process.start()
    try await phone.process.end(.closedByUser)
    #expect(phone.commands.withLock { $0.map(\.command) } == ["ping"])
    let second = try phone.appConnects()
    try await phone.process.start()
    try await phone.process.end(.discarded)
    #expect(phone.commands.withLock { $0.map(\.command) } == ["ping", "ping", "home"])
    #expect(try phone.calls().last?.hasPrefix("terminate") == true)
    withExtendedLifetime((first, second)) {}
  }

  @Test("an end in front waits until iOS no longer takes it for a crash, an end behind the Home button does not")
  func endsThatAreNoCrash() async throws {
    let phone = try FakePhone(crashSeconds: 1)
    try phone.handsConnects { _ in HandsAnswer(ms: 1, exists: true, hittable: true) }
    func seconds(_ how: EndKind, comesBack: Bool = false) async throws -> Double {
      let app = try phone.appConnects()
      let begin = ContinuousClock.now
      try await phone.process.start()
      if comesBack {
        try await Task.sleep(for: .seconds(1))
        try await phone.system.returnToApp()
      }
      let started = ContinuousClock.now
      try await phone.process.end(how)
      withExtendedLifetime(app) {}
      return (comesBack ? started : begin).duration(to: .now) / .seconds(1)
    }
    for how in [EndKind.closedByUser, .killed, .whileStoring] { #expect(try await seconds(how) >= 1) }
    #expect(try await seconds(.killed, comesBack: true) >= 0.9)
    let slow = try FakePhone(crashSeconds: 100)
    try slow.handsConnects { _ in HandsAnswer(ms: 1) }
    let app = try slow.appConnects()
    try await slow.process.start()
    try await slow.process.end(.discarded)
    #expect(try slow.calls().last?.hasPrefix("terminate") == true)
    withExtendedLifetime(app) {}
  }

  @Test("a tap and a drag end when the app has had them, and fail when they never come")
  func arrival() async throws {
    let phone = try FakePhone()
    try phone.handsConnects { _ in HandsAnswer(ms: 1) }
    let app = try phone.appConnects()
    try await phone.process.start()
    phone.touchTravel.withLock { $0 = 0.2 }
    let drag = [TimedPoint(x: 10, y: 10, ms: 0), TimedPoint(x: 10, y: 60, ms: 100)]
    for touches in [
      { try await phone.touch.tap(ScreenPoint(x: 10, y: 10), count: 2, fingers: 1) },
      { try await phone.touch.path([drag]) },
    ] as [() async throws -> Void] {
      let begin = ContinuousClock.now
      try await touches()
      #expect(begin.duration(to: .now) >= .milliseconds(200))
    }
    phone.touchTravel.withLock { $0 = nil }
    var touch = phone.touch
    touch.arrivalSeconds = 0.05
    let lost = await #expect(throws: SideError.self) {
      try await touch.tap(ScreenPoint(x: 10, y: 10), count: 1, fingers: 1)
    }
    #expect(lost?.description == "the tap did not reach the app within 0.05 s, made twice")
    withExtendedLifetime(app) {}
  }

  @Test("a touch of which the app had nothing is made once more, and one that comes twice fails")
  func lostTouch() async throws {
    let phone = try FakePhone()
    try phone.handsConnects { _ in HandsAnswer(ms: 1) }
    let app = try phone.appConnects()
    try await phone.process.start()
    var touch = phone.touch
    touch.arrivalSeconds = 0.3
    phone.lostTouches.withLock { $0 = 1 }
    try await touch.tap(ScreenPoint(x: 10, y: 10), count: 1, fingers: 1)
    #expect(phone.commands.withLock { $0.filter { $0.command == "tap" }.count } == 2)
    phone.lostTouches.withLock { $0 = 1 }
    phone.isLateWithNext.withLock { $0 = true }
    let twice = await #expect(throws: SideError.self) {
      try await touch.tap(ScreenPoint(x: 10, y: 10), count: 1, fingers: 1)
    }
    #expect(twice?.description == "the tap reached the app twice: the first one was late")
    withExtendedLifetime(app) {}
  }

  @Test("the access to the location is reset until the app itself finds it undecided")
  func resetOfTheAccess() async throws {
    let phone = try FakePhone()
    try phone.handsConnects { _ in HandsAnswer(ms: 1) }
    let app = try phone.appConnects()
    try await phone.process.start()
    phone.deafToResets.withLock { $0 = 1 }
    let before = try phone.calls().count
    var system = phone.system
    system.seconds = 30
    try await system.setLocationAccess(.notDecided)
    let reset = "privacy U1 reset location com.sunshine.app"
    #expect(try Array(phone.calls().dropFirst(before)) == [reset, reset])
    phone.deafToResets.withLock { $0 = 1000 }
    system.seconds = 0.05
    let deaf = await #expect(throws: SideError.self) { try await system.setLocationAccess(.notDecided) }
    #expect(deaf?.description == "the app's access to the location was not reset within 0 s")
    withExtendedLifetime(app) {}
  }

  @Test("an app in the background gets back the priority that iOS takes from it, each time")
  func priorityInTheBackground() async throws {
    let role = Mutex<Int32>(3)
    let writes = Mutex(0)
    var priority = BackgroundPriority()
    priority.everyMs = 1
    priority.read = { $0 == 7 ? role.withLock { $0 } : nil }
    priority.write = { _, new in
      role.withLock { $0 = new }
      writes.withLock { $0 += 1 }
      return 0
    }
    let keeper = Task { [priority] in await priority.keep(7) }
    for n in 1...3 {
      role.withLock { $0 = 6 }
      while writes.withLock({ $0 }) < n { try await Task.sleep(for: .milliseconds(1)) }
      #expect(role.withLock { $0 } == 3)
    }
    keeper.cancel()
    await keeper.value
    priority.write = { _, _ in 1 }
    role.withLock { $0 = 6 }
    // Where the system refuses it, it is not asked again.
    await priority.keep(7)
    #expect(writes.withLock { $0 } == 3)
  }

  @Test("a process that does not hear of the reset ends before the next scenario")
  func deafToTheReset() async throws {
    let phone = try FakePhone()
    try phone.handsConnects { _ in HandsAnswer(ms: 1) }
    let app = try phone.appConnects()
    try await phone.process.start()
    phone.deafToResets.withLock { $0 = 1000 }
    phone.system.changes.with { $0.location = true }
    try await phone.system.prepare(window: .standard)
    #expect(try phone.calls().contains("terminate U1 com.sunshine.app"))
    #expect(await !phone.process.isRunning)
    #expect(phone.system.changes.with { !$0.location })
    withExtendedLifetime(app) {}
  }

  @Test("typing ends when the app's model has the text")
  func typing() async throws {
    let phone = try FakePhone()
    phone.typed.withLock { $0 = TypedReading(shown: "", known: "Search") }
    try phone.handsConnects { command in
      if command.command == "type" {
        phone.typed.withLock { $0.shown = "eiger" }
        DispatchQueue.global().asyncAfter(deadline: .now() + .milliseconds(200)) {
          phone.typed.withLock { $0.known = "eiger" }
        }
      }
      return HandsAnswer(ms: 1)
    }
    let app = try phone.appConnects()
    try await phone.process.start()
    phone.editsText.withLock { $0 = true }
    try await phone.touch.type("eiger")
    #expect(phone.typed.withLock { $0.known } == "eiger")
    // A field that takes nothing ends the wait as well.
    var touch = phone.touch
    touch.typedSeconds = 0.05
    phone.typed.withLock { $0.known = "eige" }
    try await touch.type("x")
    withExtendedLifetime(app) {}
  }

  @Test("an update waits until the system has written the app's settings")
  func updateAfterSettings() async throws {
    func list(_ values: [String: Any]) throws -> Data {
      try PropertyListSerialization.data(fromPropertyList: values, format: .binary, options: 0)
    }
    let (old, new) = (try list(["debug": false]), try list(["debug": true, "opacity": 0.8, "resolution": "Fine"]))
    #expect(try SimulatorSystem.unwritten(new, in: nil) == ["debug", "opacity", "resolution"])
    #expect(try SimulatorSystem.unwritten(new, in: old) == ["debug", "opacity", "resolution"])
    #expect(try SimulatorSystem.unwritten(old, in: new) == ["debug", "opacity", "resolution"])
    #expect(try SimulatorSystem.unwritten(new, in: new) == [])

    let phone = try FakePhone()
    let plist = "Preferences/com.sunshine.app.plist"
    try phone.write(old, to: plist)
    phone.settingsList.withLock { $0 = new }
    try phone.handsConnects { _ in HandsAnswer(ms: 1) }
    let app = try phone.appConnects()
    try await phone.process.start()
    try await phone.process.end(.closedByUser)
    var system = phone.system
    system.settingsSeconds = 0.3
    let late = await #expect(throws: SideError.self) { try await system.installUpdate() }
    #expect(late?.description == "iOS has not written the settings in 0 s: debug, opacity, resolution")
    #expect(try !phone.calls().contains { $0.hasPrefix("install ") })
    // The same before the device restarts.
    await #expect(throws: SideError.self) { try await system.restart() }
    #expect(try !phone.calls().contains { $0.hasPrefix("shutdown") })
    try phone.write(new, to: plist)
    try await system.installUpdate()
    #expect(try phone.calls().contains { $0.hasPrefix("install ") })
    withExtendedLifetime(app) {}
  }

  @Test("a question of the system but the location's is one for notifications, whatever the app says")
  func otherAlerts() async throws {
    let phone = try FakePhone()
    let texts = Mutex<[(String, String)]>([])
    try phone.handsConnects { command in
      var answer = HandsAnswer(ms: 1)
      guard command.command == "snapshot", command.place == "board", command.type == "alert" else { return answer }
      answer.elements = texts.withLock { $0 }.enumerated().map { i, e in
        HandsElement(
          type: e.0, identifier: "", label: e.1, value: "", placeholder: "", frame: [0, 0, 1, 1], enabled: true,
          selected: false, focus: false, parent: i - 1)
      }
      return answer
    }
    #expect(try await phone.system.otherAlerts() == [])
    texts.withLock { $0 = [("alert", "Allow “Sunshine” to use your location?"), ("button", "Allow While Using App")] }
    #expect(try await phone.system.otherAlerts() == [])
    let title = "“Sunshine” Would Like to Send You Notifications"
    texts.withLock { $0 = [("alert", title), ("button", "Allow")] }
    #expect(try await phone.system.otherAlerts() == [title])
  }

  @Test("the device turns, and the small iPhone's landscape window is its own screen turned")
  func turns() async throws {
    let phone = try FakePhone(type: "iPhone SE (3rd generation)", width: 375, height: 667)
    try phone.handsConnects { command in
      if command.command == "rotate" {
        let isWide = command.to == "landscape"
        phone.told.withLock {
          $0.screen = ScreenRect(x: 0, y: 0, width: isWide ? 667 : 375, height: isWide ? 375 : 667)
          $0.window = $0.screen
        }
      }
      return HandsAnswer(ms: 1)
    }
    let app = try phone.appConnects()
    try await phone.system.prepare(window: .device(width: 667, height: 375))
    #expect(phone.commands.withLock { $0.last?.to } == "landscape")
    // The next run on the simulator takes it for upright.
    try await phone.system.putBack()
    #expect(phone.commands.withLock { $0.last?.to } == "portrait")
    try await phone.system.rotate(to: .landscape)
    try await phone.system.setWindow(width: 375, height: 667, aboutThatSize: false)
    #expect(phone.commands.withLock { $0.last?.to } == "portrait")
    let other = await #expect(throws: SideError.self) {
      try await phone.system.setWindow(width: 402, height: 874, aboutThatSize: false)
    }
    #expect(other?.kind == .notOnThisDevice)
    let small = await #expect(throws: SideError.self) {
      try await phone.system.setWindow(width: 300, height: 600, aboutThatSize: true)
    }
    #expect(small?.kind == .notOnThisDevice)
    withExtendedLifetime(app) {}
  }

  @Test("the iPad's window is dragged by its corner in portrait and is the seam's in landscape")
  func iPadWindows() async throws {
    let phone = try FakePhone(type: "iPad (A16)", width: 820, height: 1180)
    let toTheEdge = Mutex(0)
    try phone.handsConnects { command in
      phone.told.withLock {
        if command.command == "rotate" {
          // Only a window that fills the screen turns with it.
          if $0.window == $0.screen {
            $0.window = ScreenRect(x: 0, y: 0, width: $0.screen.height, height: $0.screen.width)
          }
          $0.screen = ScreenRect(x: 0, y: 0, width: $0.screen.height, height: $0.screen.width)
        }
        // The system puts a narrower window into the middle.
        if command.command == "drag", command.place == "board" {
          let width = (command.toX ?? 0) + 15 - $0.window.x
          let isFull = (command.toX ?? 0) + 15 >= $0.screen.width
          if isFull { toTheEdge.withLock { $0 += 1 } }
          // The first one misses the edge, as on a busy Mac on 24 December 2026.
          if isFull, toTheEdge.withLock({ $0 == 1 }) {
            $0.window = ScreenRect(x: 23, y: 0, width: 775, height: $0.screen.height)
            return
          }
          $0.window = isFull ? $0.screen : ScreenRect(x: 222.5, y: 0, width: width - 35, height: $0.screen.height)
        }
      }
      return HandsAnswer(ms: 1)
    }
    let app = try phone.appConnects()
    try await phone.system.prepare(window: .device(width: 820, height: 1180))
    try await phone.process.start()
    try await phone.system.setWindow(width: 410, height: 1180, aboutThatSize: true)
    try await phone.touch.tap(ScreenPoint(x: 10, y: 20), count: 1, fingers: 1)
    let tap = try #require(phone.commands.withLock { $0.last })
    #expect(tap.x == 232.5 && tap.y == 20 && tap.place == "board")
    try await phone.system.setWindow(width: 820, height: 1180, aboutThatSize: true)
    #expect(phone.system.screen.origin.with { $0 } == ScreenPoint(x: 0, y: 0))
    try await phone.system.rotate(to: .landscape)
    phone.told.withLock { $0.window = ScreenRect(x: 0, y: 0, width: 590, height: 820) }
    try await phone.system.setWindow(width: 590, height: 820, aboutThatSize: true)
    #expect(phone.asked.withLock { $0 } == ["harness-size 590.0 820.0"])
    withExtendedLifetime(app) {}
  }

  @Test("a backup holds a kind of data by the files that keep it, and says so only of files that exist")
  func backup() throws {
    let files = [
      FileReading(path: "Library/Preferences/com.sunshine.app.plist", isBackedUp: true),
      FileReading(path: "Library/Preferences/com.sunshine.app.local.plist", isBackedUp: true),
      FileReading(path: "Library/Application Support/Sunshine/local/tiles.sqlite", isBackedUp: false),
    ]
    func holds(_ data: KeptData) throws -> Bool {
      try SimulatorSystem.backupHolds(data, files: files, bundle: "com.sunshine.app")
    }
    #expect(try holds(.settings) && !holds(.storedTiles) && !holds(.offlineRegions))
    #expect(throws: SideError.self) { try holds(.savedPlaces) }
  }

  @Test("the corner of a window beside the screen's is that of XCTest's own snapshot")
  func cornerOfTheWindow() {
    func e(_ type: String, _ frame: [Double]) -> HandsElement {
      HandsElement(
        type: type, identifier: "", label: "", value: "", placeholder: "", frame: frame, enabled: true,
        selected: false, focus: false, parent: -1)
    }
    let app = e("application", [0, 0, 375, 1180])
    func corner(_ elements: [HandsElement], x: Double) -> Double {
      SimulatorScreen.origin(of: elements, window: ScreenPoint(x: x, y: 0)).x
    }
    #expect(corner([app, e("window", [0, 0, 375, 1180])], x: 222.5) == 0)
    #expect(corner([app, e("window", [222.5, 0, 375, 1180])], x: 222.5) == 222.5)
    #expect(corner([app], x: 222.5) == 222.5)
    #expect(corner([app, e("window", [5, 0, 375, 1180])], x: 0) == 0)
  }

  @Test("the app's process adds what XCTest does not say of an element")
  func addedReadings() {
    func e(_ type: String, _ id: String, _ frame: [Double], in parent: Int) -> HandsElement {
      HandsElement(
        type: type, identifier: id, label: id, value: "", placeholder: "", frame: frame, enabled: true,
        selected: false, focus: false, parent: parent)
    }
    var all = SimulatorScreen.snapshots(
      [
        e("application", "", [100, 0, 400, 800], in: -1), e("other", "settings-page", [100, 0, 400, 800], in: 0),
        e("text", "title", [110, 10, 80, 20], in: 1), e("other", "time-tape", [100, 700, 400, 60], in: 1),
        e("button", "option", [100, 100, 400, 48], in: 1), e("button", "option", [100, 200, 400, 48], in: 1),
        e("text", "line", [100, 300, 400, 20], in: 1), e("link", "", [150, 300, 60, 20], in: 6),
      ], origin: ScreenPoint(x: 100, y: 0))
    var reading = ScreenReading()
    func item(_ id: String, _ y: Double, _ change: (inout ScreenReading.Item) -> Void) {
      var item = ScreenReading.Item(id: id, frame: ScreenRect(x: 0, y: y, width: 400, height: 48))
      change(&item)
      reading.items.append(item)
    }
    item("settings-page", 0) { $0.declaredRole = "page" }
    item("title", 10) { $0.isHeading = true }
    item("time-tape", 700) {
      $0.isAdjustable = true
      $0.actions = ["Earlier", "Later"]
    }
    item("option", 201) {
      $0.declaredRole = "option"
      $0.lines = ["second"]
    }
    let whole = ScreenRect(x: 0, y: 0, width: 400, height: 800)
    reading.scrollers = [.init(frame: whole, offset: 12, contentHeight: 1600, visibleHeight: 800)]
    SimulatorScreen.add(reading, to: &all)
    #expect(all.map(\.role) == ["window", "page", "heading", "adjustable control", "button", "option", "text", "link"])
    #expect(all[3].actions == ["Earlier", "Later"] && all[5].lines == ["second"] && all[4].lines.isEmpty)
    #expect(all[1].scroll == .init(offset: 12, contentHeight: 1600, visibleHeight: 800, area: whole))
    #expect(all[0].scroll == nil)
    // Between the bars, where the list says so.
    let visible = ScreenRect(x: 0, y: 60, width: 400, height: 700)
    reading.scrollers[0].visible = visible
    SimulatorScreen.add(reading, to: &all)
    #expect(all[1].scroll?.area == visible && Snapshot(all).visibleArea(of: 1) == visible)
    #expect(all[6].links.first?.frame == ScreenRect(x: 50, y: 300, width: 60, height: 20))
  }

  @Test("lines of the debug box without room can be read, and do not count as shown")
  func givenWay() throws {
    func e(_ type: String, _ id: String, _ label: String, _ frame: [Double], in parent: Int) -> HandsElement {
      HandsElement(
        type: type, identifier: id, label: label, value: "", placeholder: "", frame: frame, enabled: true,
        selected: false, focus: false, parent: parent)
    }
    var reading = ScreenReading()
    reading.givenWay = ["Horizon tiles: network 0, storage 5, memory 0, unavailable 0", "Memory: 1.0 MiB"]
    let window = e("application", "", "Sunshine", [0, 0, 402, 874], in: -1)
    var none = SimulatorScreen.snapshots([window])
    SimulatorScreen.add(reading, to: &none)
    var snapshot = Snapshot(none)
    #expect(try snapshot.find(.id("debug-box")) == nil && snapshot.visibleText(0).isEmpty)
    let hidden = try #require(none.firstIndex { $0.id == "debug-box" })
    #expect(DebugTiles.count("storage", for: "horizon", in: DebugTiles.text(of: hidden, in: none)) == 5)

    var cut = SimulatorScreen.snapshots([
      window, e("other", "debug-box", "", [8, 360, 386, 37], in: 0),
      e("text", "", "Overlay tiles: network 2, storage 0, memory 0, unavailable 0", [16, 363, 370, 31], in: 1),
    ])
    SimulatorScreen.add(reading, to: &cut)
    snapshot = Snapshot(cut)
    let box = try snapshot.element(.id("debug-box"))
    #expect(snapshot.visibleText(box) == cut[2].text)
    let text = DebugTiles.text(of: box, in: cut)
    #expect(DebugTiles.count("network", for: "overlay", in: text) == 2)
    #expect(DebugTiles.count("network", for: "horizon", in: text) == 0)
  }

  @Test("a list's position belongs to XCTest's own list, not to the page with its header")
  func listOfAPage() {
    func e(_ type: String, _ id: String, _ frame: [Double], in parent: Int) -> HandsElement {
      HandsElement(
        type: type, identifier: id, label: id, value: "", placeholder: "", frame: frame, enabled: true,
        selected: false, focus: false, parent: parent)
    }
    var all = SimulatorScreen.snapshots([
      e("application", "", [0, 0, 400, 800], in: -1), e("other", "settings-page", [0, 0, 400, 800], in: 0),
      e("button", "settings-back", [0, 60, 44, 44], in: 1), e("scroller", "", [0, 110, 400, 690], in: 1),
      e("text", "first", [0, 90, 80, 20], in: 3),
    ])
    var reading = ScreenReading()
    let list = ScreenRect(x: 0, y: 110, width: 400, height: 690)
    reading.scrollers = [.init(frame: list, offset: 40, contentHeight: 1600, visibleHeight: 690)]
    SimulatorScreen.add(reading, to: &all, scrollers: [3])
    #expect(all[1].scroll == nil && all[3].scroll?.offset == 40)
    let screen = Snapshot(all)
    #expect(screen.scroller(of: 4) == 3 && screen.scroller(of: 2) == nil && screen.scroller(meantBy: 1) == 3)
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
