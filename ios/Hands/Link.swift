// Hands' end of its link with the driver (design D6.1): JSON objects over TCP on the loopback, which
// the simulator shares with the Mac, each after its length in 4 bytes, the most significant first.
// The driver's end is SunshineHarness/Devices/Simulator/HandsClient.swift. Trust-critical (QA-8).
import Darwin
import Foundation

typealias Message = [String: Any]

final class HandsLink {
  private let descriptor: Int32

  private init(_ descriptor: Int32) { self.descriptor = descriptor }

  /// The driver's port: `TEST_RUNNER_SUNSHINE_HANDS_PORT` of xcodebuild's environment, else 8097.
  static var port: UInt16 {
    ProcessInfo.processInfo.environment["SUNSHINE_HANDS_PORT"].flatMap { UInt16($0) } ?? 8097
  }

  /// Tries to connect until `seconds` are over: the driver may start later than the test.
  static func toDriver(seconds: Double) -> HandsLink? {
    signal(SIGPIPE, SIG_IGN)
    let end = Date(timeIntervalSinceNow: seconds)
    while Date() < end {
      if let descriptor = connected() { return HandsLink(descriptor) }
      usleep(100_000)
    }
    return nil
  }

  private static func connected() -> Int32? {
    let descriptor = socket(AF_INET, SOCK_STREAM, 0)
    if descriptor < 0 { return nil }
    var address = sockaddr_in()
    address.sin_family = sa_family_t(AF_INET)
    address.sin_port = port.bigEndian
    address.sin_addr.s_addr = inet_addr("127.0.0.1")
    let size = socklen_t(MemoryLayout<sockaddr_in>.size)
    let result = withUnsafePointer(to: &address) { pointer in
      pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) { connect(descriptor, $0, size) }
    }
    if result != 0 {
      close(descriptor)
      return nil
    }
    var on: Int32 = 1
    setsockopt(descriptor, Int32(IPPROTO_TCP), TCP_NODELAY, &on, socklen_t(MemoryLayout<Int32>.size))
    return descriptor
  }

  /// Sends one message; false: the link is closed.
  func send(_ message: Message) -> Bool {
    guard JSONSerialization.isValidJSONObject(message),
      let body = try? JSONSerialization.data(withJSONObject: message)
    else { return send(["error": "Hands' answer is no JSON"]) }
    let count = UInt32(body.count)
    var bytes: [UInt8] = [
      UInt8(count >> 24 & 255), UInt8(count >> 16 & 255), UInt8(count >> 8 & 255), UInt8(count & 255),
    ]
    bytes.append(contentsOf: body)
    var sent = 0
    while sent < bytes.count {
      let n = bytes[sent...].withUnsafeBytes { write(descriptor, $0.baseAddress, $0.count) }
      if n <= 0 { return false }
      sent += n
    }
    return true
  }

  /// Waits for the next message; nil when the link is closed.
  func next() -> Message? {
    guard let head = read(4) else { return nil }
    guard let body = read(head.reduce(0) { $0 << 8 | Int($1) }) else { return nil }
    return (try? JSONSerialization.jsonObject(with: Data(body))) as? Message ?? [:]
  }

  private func read(_ count: Int) -> [UInt8]? {
    var bytes = [UInt8](repeating: 0, count: count)
    var got = 0
    while got < count {
      let n = bytes[got...].withUnsafeMutableBytes { recv(descriptor, $0.baseAddress, $0.count, 0) }
      if n <= 0 { return nil }
      got += n
    }
    return bytes
  }
}
