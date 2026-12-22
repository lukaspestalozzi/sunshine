// The real HTTP engine against a server on the loopback (design D5.7).
import SunshineApple
import SunshinePlatform
import XCTest

/// The first line and the headers of an answer.
private func answerHead(_ status: String, _ length: Int, _ more: String = "") -> String {
  "HTTP/1.1 \(status)\r\nContent-Type: application/json\r\nX-Content-Type-Options: nosniff\r\n"
    + "Content-Length: \(length)\r\n\(more)\r\n"
}

/// The first part of a body. URLSession tells of the headers only with some of the body, whatever type the
/// server states (rounds 7 and 9: not after 10 s without any).
private let firstPart = String(repeating: "a", count: 2048)

final class HttpTests: XCTestCase {
  /// What a request was told, and the end of waiting for it.
  @MainActor private final class Receiver {
    private(set) var events: [HttpEvent] = []
    let ended = XCTestExpectation(description: "the request ended")
    var onEvent: (HttpEvent) -> Void = { _ in }

    func take(_ event: HttpEvent) {
      events.append(event)
      onEvent(event)
      switch event {
      case .done, .failed: ended.fulfill()
      default: break
      }
    }
    var status: Int? {
      for case .headers(let status, _) in events { return status }
      return nil
    }
    var body: String? {
      if case .done(let data) = events.last { String(decoding: data, as: UTF8.self) } else { nil }
    }
  }

  @MainActor private func get(
    _ http: DeviceHttp, _ address: String, _ headers: [String: String] = [:]
  ) -> Receiver {
    let receiver = Receiver()
    _ = http.start(HttpRequest(url: address, headers: headers)) { receiver.take($0) }
    XCTAssertTrue(receiver.events.isEmpty, "an event came inside the call")
    wait(for: [receiver.ended], timeout: 20)
    return receiver
  }

  @MainActor func testTheEventsComeInOrderAndTheHeadersBeforeTheWholeBody() throws {
    // The server holds the rest of the body back until the client has heard of the headers.
    let headersCame = DispatchSemaphore(value: 0)
    let server = try LoopbackServer { _, write in
      write(answerHead("200 OK", firstPart.utf8.count + 6, "ETag: \"a\"\r\n") + firstPart)
      guard headersCame.wait(timeout: .now() + 10) == .success else { return }
      write("abc")
      Thread.sleep(forTimeInterval: 0.2)
      write("def")
    }
    defer { server.stop() }
    let http = DeviceHttp()
    let receiver = Receiver()
    receiver.onEvent = { if case .headers = $0 { headersCame.signal() } }
    _ = http.start(HttpRequest(url: server.address)) { receiver.take($0) }
    wait(for: [receiver.ended], timeout: 20)

    XCTAssertEqual(receiver.events.first, .connected)
    guard receiver.events.count > 1, case .headers(let status, let headers) = receiver.events[1] else {
      return XCTFail("no headers after the connection: \(receiver.events)")
    }
    XCTAssertEqual(status, 200)
    XCTAssertEqual(headers.first { $0.key.lowercased() == "etag" }?.value, "\"a\"")
    XCTAssertEqual(receiver.events.last, .done(Data((firstPart + "abcdef").utf8)))
    let counts = receiver.events.dropFirst(2).dropLast()
    XCTAssertEqual(counts.last, .progress(bytes: firstPart.utf8.count + 6))
    XCTAssertEqual(counts.count, receiver.events.count - 3)
  }

  @MainActor func testNoEventComesAfterTheCancel() throws {
    let headersCame = DispatchSemaphore(value: 0)
    let server = try LoopbackServer { _, write in
      write(answerHead("200 OK", firstPart.utf8.count + 3) + firstPart)
      guard headersCame.wait(timeout: .now() + 10) == .success else { return }
      write("abc")
    }
    defer { server.stop() }
    let http = DeviceHttp()
    let receiver = Receiver()
    let cancelled = expectation(description: "cancelled")
    var request: Cancel?
    receiver.onEvent = { event in
      guard case .headers = event else { return }
      request?.cancel()
      headersCame.signal()
      cancelled.fulfill()
    }
    request = http.start(HttpRequest(url: server.address)) { receiver.take($0) }
    wait(for: [cancelled], timeout: 20)
    let quiet = expectation(description: "a while later")
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { quiet.fulfill() }
    wait(for: [quiet], timeout: 20)
    XCTAssertEqual(receiver.events.count, 2, "\(receiver.events)")
  }

  @MainActor func testEveryRequestGoesToTheServerWithTheAppsHeadersAlone() throws {
    let server = try LoopbackServer { _, write in
      write(answerHead("200 OK", 2, "Cache-Control: max-age=3600\r\nETag: \"a\"\r\nSet-Cookie: a=b\r\n") + "ok")
    }
    defer { server.stop() }
    let http = DeviceHttp()
    for _ in 0..<2 {
      let headers = ["User-Agent": "Sunshine/0 (iOS; test)", "Accept-Language": "*"]
      XCTAssertEqual(get(http, server.address, headers).body, "ok")
    }
    XCTAssertEqual(server.requests.count, 2, "an answer came from a cache")
    for request in server.requests.map({ $0.lowercased() }) {
      XCTAssertTrue(request.contains("\r\nuser-agent: sunshine/0 (ios; test)"), request)
      // The session adds no header with the languages of the device beside the app's own.
      let languages = request.components(separatedBy: "\r\n").filter { $0.hasPrefix("accept-language:") }
      XCTAssertEqual(languages, ["accept-language: *"], request)
      XCTAssertFalse(request.contains("\r\ncookie:"), request)
      XCTAssertFalse(request.contains("\r\nif-none-match:"), request)
    }
  }

  @MainActor func testAnErrorStatusIsAnAnswerAndABrokenOneAFailure() throws {
    let server = try LoopbackServer { head, write in
      if head.hasPrefix("GET /missing ") { write(answerHead("404 Not Found", 0)) }
      if head.hasPrefix("GET /unchanged ") { write("HTTP/1.1 304 Not Modified\r\n\r\n") }
      if head.hasPrefix("GET /short ") {
        write(answerHead("200 OK", 100) + "abc")
      }
    }
    let http = DeviceHttp()
    let missing = get(http, server.address + "/missing")
    XCTAssertEqual(missing.status, 404)
    XCTAssertEqual(missing.body, "")
    XCTAssertEqual(get(http, server.address + "/unchanged", ["If-None-Match": "\"a\""]).status, 304)
    XCTAssertEqual(get(http, server.address + "/broken").events.last, .failed(.network))
    server.stop()
    XCTAssertEqual(get(http, "http://localhost:1/").events, [.failed(.network)])
    XCTAssertEqual(get(http, "no address").events, [.failed(.network)])
  }

  @MainActor func testARedirectIsFollowedOnTheSameServerOnly() throws {
    let server = try LoopbackServer { head, write in
      if head.hasPrefix("GET /here ") {
        write(answerHead("302 Found", 0, "Location: /there\r\n"))
      } else if head.hasPrefix("GET /away ") {
        write(answerHead("302 Found", 0, "Location: http://elsewhere.invalid/\r\n"))
      } else {
        write(answerHead("200 OK", 2) + "ok")
      }
    }
    defer { server.stop() }
    let http = DeviceHttp()
    XCTAssertEqual(get(http, server.address + "/here").body, "ok")
    let away = get(http, server.address + "/away")
    XCTAssertEqual(away.status, 302)
    if case .done = away.events.last {} else { XCTFail("\(away.events)") }
  }

  /// NETW-6: a slow answer over a connection that stands is not a missing connection.
  @MainActor func testARequestOverAnOpenConnectionIsConnectedBeforeItsAnswer() throws {
    let connectedCame = DispatchSemaphore(value: 0)
    let server = try LoopbackServer { head, write in
      if head.hasPrefix("GET /slow "), connectedCame.wait(timeout: .now() + 10) != .success { return }
      if !head.hasPrefix("GET /gone ") { write(answerHead("200 OK", 2) + "ok") }
    }
    let http = DeviceHttp()
    XCTAssertEqual(get(http, server.address + "/first").body, "ok")
    let receiver = Receiver()
    receiver.onEvent = { if $0 == .connected { connectedCame.signal() } }
    _ = http.start(HttpRequest(url: server.address + "/slow")) { receiver.take($0) }
    wait(for: [receiver.ended], timeout: 20)
    XCTAssertEqual(receiver.body, "ok", "\(receiver.events)")
    XCTAssertEqual(receiver.events.filter { $0 == .connected }.count, 1)

    // The server has gone: the next request has no connection, and does not say so.
    server.stop()
    _ = get(http, server.address + "/gone")
    XCTAssertEqual(get(http, server.address + "/gone").events, [.failed(.network)])
  }
}
