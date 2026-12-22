// A small HTTP server on the loopback for the tests of `DeviceHttp`: no test asks a live server (QA-6).
import Foundation
import SunshinePlatform

/// Answers every request with what `answer` makes of its first line and headers. An answer writes its
/// parts itself and may wait between them. A connection stays open for the next request.
final class LoopbackServer: Sendable {
  typealias Write = (String) -> Void

  let port: UInt16
  private let listener: Int32
  private let heads = Guarded<[String]>([])
  private let answer: @Sendable (_ head: String, _ write: Write) -> Void

  /// The first lines and headers of the requests that have come, as the client wrote them.
  var requests: [String] { heads.with { $0 } }
  var address: String { "http://localhost:\(port)" }

  init(_ answer: @escaping @Sendable (_ head: String, _ write: Write) -> Void) throws {
    // A client that has gone must not end the process.
    signal(SIGPIPE, SIG_IGN)
    self.answer = answer
    listener = socket(AF_INET, SOCK_STREAM, 0)
    var place = sockaddr_in()
    place.sin_family = sa_family_t(AF_INET)
    place.sin_addr.s_addr = UInt32(0x7F00_0001).bigEndian
    var length = socklen_t(MemoryLayout<sockaddr_in>.size)
    let listener = listener
    let isBound = withUnsafeMutablePointer(to: &place) { place in
      place.withMemoryRebound(to: sockaddr.self, capacity: 1) { address in
        bind(listener, address, length) == 0 && listen(listener, 8) == 0 && getsockname(listener, address, &length) == 0
      }
    }
    port = UInt16(bigEndian: place.sin_port)
    guard isBound else { throw HttpFailure.network }
    Thread { self.takeConnections() }.start()
  }

  /// Takes no connection any more. Call it at the end of the test: the listening thread keeps the
  /// server until then.
  func stop() {
    shutdown(listener, Int32(SHUT_RDWR))
    close(listener)
  }

  private func takeConnections() {
    while true {
      let connection = accept(listener, nil, nil)
      guard connection >= 0 else { return }
      Thread { self.serve(connection) }.start()
    }
  }

  private func serve(_ connection: Int32) {
    defer { close(connection) }
    var received = ""
    var bytes = [UInt8](repeating: 0, count: 4096)
    while true {
      guard let end = received.range(of: "\r\n\r\n") else {
        let count = recv(connection, &bytes, bytes.count, 0)
        guard count > 0 else { return }
        received += String(decoding: bytes[0..<count], as: UTF8.self)
        continue
      }
      let head = String(received[..<end.lowerBound])
      received = String(received[end.upperBound...])
      heads.with { $0.append(head) }
      var hasWritten = false
      answer(head) { text in
        hasWritten = true
        let part = Array(text.utf8)
        _ = send(connection, part, part.count, 0)
      }
      // No answer: the connection breaks.
      guard hasWritten else { return }
    }
  }
}
