import Foundation
import Synchronization

public enum LinkError: Error, Hashable, Sendable, CustomStringConvertible {
  /// The other end has closed the connection, as the end of its process does.
  case closed
  case timeout
  case broken(String)

  public var description: String {
    switch self {
    case .closed: "the link is closed by its other end"
    case .timeout: "nothing came through the link within its limit"
    case .broken(let what): "the link: \(what)"
    }
  }
}

/// A connected stream socket on the machine's loopback. Its calls block; one thread reads and one
/// writes at a time. `Link` puts it on threads of its own.
public final class StreamSocket: Sendable {
  private let descriptor: Mutex<Int32>

  init(_ descriptor: Int32) {
    self.descriptor = Mutex(descriptor)
    #if canImport(Darwin)
      var on: Int32 = 1
      setsockopt(descriptor, SOL_SOCKET, SO_NOSIGPIPE, &on, socklen_t(MemoryLayout<Int32>.size))
    #endif
  }

  deinit { close() }

  private var fd: Int32 { descriptor.withLock { $0 } }

  /// Two sockets that are connected with each other.
  public static func pair() throws -> (StreamSocket, StreamSocket) {
    var ends: [Int32] = [0, 0]
    #if canImport(Glibc)
      let kind = Int32(SOCK_STREAM.rawValue)
    #else
      let kind = SOCK_STREAM
    #endif
    guard socketpair(AF_UNIX, kind, 0, &ends) == 0 else { throw failure("socketpair") }
    return (StreamSocket(ends[0]), StreamSocket(ends[1]))
  }

  /// Connects to a port of this machine.
  public static func connect(port: UInt16) throws -> StreamSocket {
    let fd = try open()
    var address = loopback(port)
    let result = withUnsafePointer(to: &address) {
      $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
        systemConnect(fd, $0, socklen_t(MemoryLayout<sockaddr_in>.size))
      }
    }
    let socket = StreamSocket(fd)
    guard result == 0 else { throw failure("connect to port \(port)") }
    return socket
  }

  fileprivate static func open() throws -> Int32 {
    #if canImport(Glibc)
      let fd = socket(AF_INET, Int32(SOCK_STREAM.rawValue), 0)
    #else
      let fd = socket(AF_INET, SOCK_STREAM, 0)
    #endif
    guard fd >= 0 else { throw failure("socket") }
    var on: Int32 = 1
    setsockopt(fd, Int32(IPPROTO_TCP), TCP_NODELAY, &on, socklen_t(MemoryLayout<Int32>.size))
    return fd
  }

  fileprivate static func loopback(_ port: UInt16) -> sockaddr_in {
    var address = sockaddr_in()
    address.sin_family = sa_family_t(AF_INET)
    address.sin_port = port.bigEndian
    address.sin_addr.s_addr = UInt32(0x7f00_0001).bigEndian
    return address
  }

  fileprivate static func failure(_ call: String) -> LinkError {
    .broken("\(call): \(String(cString: strerror(errno)))")
  }

  public func write(_ data: Data) throws {
    var sent = 0
    while sent < data.count {
      let n = data.withUnsafeBytes { bytes -> Int in
        #if canImport(Darwin)
          send(fd, bytes.baseAddress! + sent, data.count - sent, 0)
        #else
          send(fd, bytes.baseAddress! + sent, data.count - sent, Int32(MSG_NOSIGNAL))
        #endif
      }
      if n > 0 {
        sent += n
      } else if n < 0, errno == EINTR {
        continue
      } else {
        // The system's name for a connection that the other end has closed.
        throw errno == EPIPE ? LinkError.closed : Self.failure("send")
      }
    }
  }

  /// Exactly so many bytes.
  public func read(_ count: Int) throws -> Data {
    guard count > 0 else { return Data() }
    var data = Data(count: count)
    var got = 0
    while got < count {
      let n = data.withUnsafeMutableBytes { recv(fd, $0.baseAddress! + got, count - got, 0) }
      if n > 0 {
        got += n
      } else if n < 0, errno == EINTR {
        continue
      } else {
        throw n == 0 ? LinkError.closed : Self.failure("recv")
      }
    }
    return data
  }

  /// Wakes a thread that reads or writes, which then gets `closed`.
  public func shutDown() {
    let fd = fd
    guard fd >= 0 else { return }
    #if canImport(Glibc)
      _ = shutdown(fd, Int32(SHUT_RDWR))
    #else
      _ = shutdown(fd, SHUT_RDWR)
    #endif
  }

  private func close() {
    let fd = descriptor.withLock { fd in
      defer { fd = -1 }
      return fd
    }
    if fd >= 0 { systemClose(fd) }
  }
}

/// Waits for connections to a free port of the loopback.
public final class ListeningSocket: Sendable {
  private let fd: Int32
  public let port: UInt16

  /// Port 0 takes a free one.
  public init(port: UInt16 = 0) throws {
    let fd = try StreamSocket.open()
    var on: Int32 = 1
    setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &on, socklen_t(MemoryLayout<Int32>.size))
    var address = StreamSocket.loopback(port)
    let size = socklen_t(MemoryLayout<sockaddr_in>.size)
    let bound = withUnsafePointer(to: &address) {
      $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { bind(fd, $0, size) }
    }
    guard bound == 0, listen(fd, 4) == 0 else {
      let error = StreamSocket.failure("listen on port \(port)")
      systemClose(fd)
      throw error
    }
    var length = size
    _ = withUnsafeMutablePointer(to: &address) {
      $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { getsockname(fd, $0, &length) }
    }
    self.fd = fd
    self.port = UInt16(bigEndian: address.sin_port)
  }

  deinit { systemClose(fd) }

  /// The next connection; blocks at most `timeoutMs`.
  public func accept(timeoutMs: Int32) throws -> StreamSocket {
    var waiting = pollfd(fd: fd, events: Int16(POLLIN), revents: 0)
    let ready = poll(&waiting, 1, timeoutMs)
    guard ready != 0 else { throw LinkError.timeout }
    let connected = systemAccept(fd)
    guard ready > 0, connected >= 0 else { throw StreamSocket.failure("accept") }
    return StreamSocket(connected)
  }
}

// The system's functions whose names the types above use for their own members.
private func systemClose(_ fd: Int32) { close(fd) }
private func systemConnect(_ fd: Int32, _ address: UnsafePointer<sockaddr>, _ size: socklen_t) -> Int32 {
  connect(fd, address, size)
}
private func systemAccept(_ fd: Int32) -> Int32 { accept(fd, nil, nil) }
