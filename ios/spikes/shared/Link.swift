import Foundation

#if canImport(Darwin)
  import Darwin
#else
  import Glibc
#endif

typealias Message = [String: Any]

/// The port of the driver (`rig.mjs`) on the Mac's loopback, which the simulator shares.
let driverPort: UInt16 = 8097

/// One end of the link to the driver: JSON messages over TCP, each after its length in 4 bytes,
/// the most significant first.
final class Link: @unchecked Sendable {
  /// How long the connection took, in ms, the wait for a driver that listens included.
  let connectMs: Double
  private let socketNumber: Int32
  private let writing = NSLock()

  private init(socketNumber: Int32, connectMs: Double) {
    self.socketNumber = socketNumber
    self.connectMs = connectMs
  }

  /// Tries to connect until `seconds` are over.
  static func toDriver(port: UInt16 = driverPort, seconds: Double) -> Link? {
    signal(SIGPIPE, SIG_IGN)
    let start = Date()
    while Date().timeIntervalSince(start) < seconds {
      if let number = connected(port) {
        return Link(socketNumber: number, connectMs: Date().timeIntervalSince(start) * 1000)
      }
      usleep(50_000)
    }
    return nil
  }

  private static func connected(_ port: UInt16) -> Int32? {
    #if canImport(Darwin)
      let number = socket(AF_INET, SOCK_STREAM, 0)
    #else
      let number = socket(AF_INET, Int32(SOCK_STREAM.rawValue), 0)
    #endif
    if number < 0 { return nil }
    var address = sockaddr_in()
    address.sin_family = sa_family_t(AF_INET)
    address.sin_port = port.bigEndian
    address.sin_addr.s_addr = inet_addr("127.0.0.1")
    let size = socklen_t(MemoryLayout<sockaddr_in>.size)
    let result = withUnsafePointer(to: &address) { pointer in
      pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) { connect(number, $0, size) }
    }
    if result != 0 {
      close(number)
      return nil
    }
    var on: Int32 = 1
    setsockopt(number, Int32(IPPROTO_TCP), TCP_NODELAY, &on, socklen_t(MemoryLayout<Int32>.size))
    return number
  }

  /// Sends one message; safe from any thread. A closed link swallows it.
  func post(_ message: Message) {
    guard JSONSerialization.isValidJSONObject(message),
      let body = try? JSONSerialization.data(withJSONObject: message)
    else {
      if message["error"] == nil {
        post(["id": message["id"] ?? 0, "error": "the answer is not valid JSON"])
      }
      return
    }
    let count = UInt32(body.count)
    var bytes: [UInt8] = [
      UInt8(count >> 24 & 255), UInt8(count >> 16 & 255), UInt8(count >> 8 & 255), UInt8(count & 255),
    ]
    bytes.append(contentsOf: body)
    writing.lock()
    defer { writing.unlock() }
    var sent = 0
    while sent < bytes.count {
      let n = bytes[sent...].withUnsafeBytes { write(socketNumber, $0.baseAddress, $0.count) }
      if n <= 0 { return }
      sent += n
    }
  }

  /// Waits for the next message; nil when the link is closed.
  func next() -> Message? {
    guard let head = read(4) else { return nil }
    let count = head.reduce(0) { $0 << 8 | Int($1) }
    guard let body = read(count) else { return nil }
    return (try? JSONSerialization.jsonObject(with: Data(body))) as? Message ?? [:]
  }

  private func read(_ count: Int) -> [UInt8]? {
    var bytes = [UInt8](repeating: 0, count: count)
    var got = 0
    while got < count {
      let n = bytes[got...].withUnsafeMutableBytes { recv(socketNumber, $0.baseAddress, $0.count, 0) }
      if n <= 0 { return nil }
      got += n
    }
    return bytes
  }
}

/// A number of a message, whatever JSON made of it.
func number(_ message: Message, _ key: String, _ otherwise: Double = 0) -> Double {
  (message[key] as? NSNumber)?.doubleValue ?? otherwise
}
