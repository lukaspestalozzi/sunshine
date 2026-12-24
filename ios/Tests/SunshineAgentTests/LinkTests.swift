import Foundation
import SunshineCore
import SunshinePlatform
import Testing

@testable import SunshineAgent

/// The messages and how they travel (design D6.2).
@Suite("The link")
struct LinkTests {
  static let now = Instant(ms: 1_766_314_800_000)
  static let place = LatLon(lat: 46.6863, lon: 7.8632)
  static let window = WindowMetrics(width: 375, height: 667)

  static func state() -> SeamState {
    var state = SeamState(
      now: now, zone: TableZone(id: "Europe/Zurich", initialOffset: 3600, rows: []))
    state.connectivity = .withoutInternet
    state.apply(StorageCommand.condition(.full))
    state.apply(SystemCommand.screenReader(true))
    return state
  }

  /// One message of every case.
  static let requests: [SideRequest] = [
    .hello, .newScenario(ScenarioSeed(name: "a", state: state())), .resume(state()),
    .launch(LaunchRequest(start: .restore, window: window)), .setTime(now), .nextDue,
    .idle(limitMs: 60_000, isLast: true),
    .deliver(HttpDelivery(request: 1, what: .answer(status: 200, headers: ["A": "b"], body: Blob(Data([0, 1, 255]))))),
    .deliver(HttpDelivery(request: 2, what: .failure(.timeout))), .setConnectivity(.offline),
    .deliverAll([
      HttpDelivery(request: 3, what: .answer(status: 200, headers: [:], body: Blob(Data([4])))),
      HttpDelivery(request: 4, what: .connected),
      HttpDelivery(request: 5, what: .answer(status: 200, headers: [:], body: Blob(Data([5, 6])))),
    ]),
    .location(.access(.denied)), .storage(.freeBytes(1)),
    .storage(
      .seed(.tile(.map, TileKey(z: 1, x: 0, y: 1), status: 200, headers: [:], body: Blob(Data([7])), receivedAt: now))),
    .storage(.endProcess(at: StoringTile(kind: .elevation, key: TileKey(z: 1, x: 0, y: 1), losesPower: true))),
    .system(.zone(TableZone(id: "UTC", initialOffset: 0, rows: []))), .background(.stop), .overrides(.sun(nil)),
    .read(.states(id: "map")), .read(.regionTiles(centre: place, zoom: 12, window: window)),
    .accessibilityAction(name: "Later", id: "time-tape"),
    .touches(id: "map", [[TimedPoint(x: 1, y: 2, ms: 0), TimedPoint(x: 3, y: 4, ms: 16)], []]), .resize(window),
    .pixels(PixelArea(ScreenRect(x: 0, y: 0, width: 10, height: 10))),
    .run(
      WorkRequest(
        work: "overlay", window: window, centre: place, zoom: 12, at: now, resolution: "Normal", repetitions: 3)),
    .stub("text a b"),
  ]

  @Test("a message is the same after its frame, blobs included", arguments: requests.indices)
  func frames(_ i: Int) throws {
    let frame = try Framing.encode(Self.requests[i])
    var rest = frame
    let read = try Framing.read(SideRequest.self) { count in
      guard rest.count >= count else { throw LinkError.closed }
      defer { rest = Data(rest.dropFirst(count)) }
      return Data(rest.prefix(count))
    }
    #expect(rest.isEmpty)
    #expect("\(read)" == "\(Self.requests[i])")
  }

  @Test("every message goes through a socket pair as it was sent", .timeLimit(.minutes(1)))
  func everyMessage() async throws {
    let (driver, app) = try StreamSocket.pair()
    let side = LinkSide(driver)
    LinkServer(app).serve { .answer(.texts(["\($0)"])) }
    for request in Self.requests {
      guard case .answer(.texts(let heard)) = try await side.send(request) else {
        Issue.record("no answer to \(request)")
        continue
      }
      #expect(heard == ["\(request)"])
    }
    side.close()
  }

  @Test("a blob travels as bytes, not as text")
  func blobs() throws {
    let body = Blob(Data(repeating: 0xff, count: 100_000))
    let frame = try Framing.encode(SideResponse.pixels(PixelBlock(width: 1, height: 1, scale: 3, rgba: body)))
    #expect(frame.count < 100_300)
  }

  @Test("a frame out of step is refused")
  func broken() {
    #expect(throws: LinkError.self) {
      try Framing.read(SideRequest.self) { Data(repeating: 0xff, count: $0) }
    }
  }

  @Test("answers and errors come back through a socket, and the end of the process is seen", .timeLimit(.minutes(1)))
  func socket() async throws {
    let (driver, app) = try StreamSocket.pair()
    let side = LinkSide(driver)
    let server = LinkServer(app)
    server.serve { request in
      switch request {
      case .setTime(let s): .due(DueReport(fired: Int(s.ms)))
      case .pixels: .pixels(PixelBlock(width: 1, height: 1, scale: 3, rgba: Blob(Data([1, 2, 3, 4]))))
      case .hello: .hello(processID: 7)
      default: .failed(SideError(.notOnThisDevice, "not here"))
      }
    }
    for i in 0..<100 { #expect(try await side.setTime(Instant(ms: Int64(i))) == DueReport(fired: i)) }
    let block = try await side.pixels(PixelArea(ScreenRect(x: 0, y: 0, width: 1, height: 1)))
    #expect(block.rgba.data == Data([1, 2, 3, 4]))
    await #expect(throws: SideError(.notOnThisDevice, "not here")) { try await side.stub("x") }
    // Another message's answer is a fault of the agent.
    await #expect(throws: SideError.self) { try await side.newScenario(ScenarioSeed(name: "", state: Self.state())) }
    server.close()
    await #expect(throws: LinkError.closed) { try await side.nextDue() }
  }

  @Test("a connection that breaks says how, and does not pass for the end of the process")
  func reset() throws {
    let near: StreamSocket
    do {
      // The far end goes with a message that it has not read: the system then resets the connection.
      let (one, far) = try StreamSocket.pair()
      try one.write(Data([1]))
      near = one
      _ = far
    }
    #expect(throws: LinkError.broken("recv: Connection reset by peer")) { try near.read(1) }
  }

  @Test("a port of this machine connects both ends", .timeLimit(.minutes(1)))
  func port() async throws {
    let listening = try ListeningSocket()
    let driver = try StreamSocket.connect(port: listening.port)
    let app = try listening.accept(timeoutMs: 5000)
    LinkServer(app).serve { _ in .hello(processID: 7) }
    guard case .hello(7) = try await LinkSide(driver).send(.hello) else {
      Issue.record("no hello")
      return
    }
    #expect(throws: LinkError.timeout) { try listening.accept(timeoutMs: 20) }
  }
}
