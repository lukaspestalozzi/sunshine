import CWebPEncoder
import Foundation
import SunshineAgent
import SunshineCore
import SunshinePlatform

/// What a server does with a request.
public struct ServerAnswer: Sendable, Hashable {
  public enum Outcome: Sendable, Hashable {
    case answer(status: Int, headers: [String: String], body: Data)
    /// Step 10: takes the request and sends nothing until the held requests are answered.
    case silence
    /// Step 11: no connection is made.
    case refused
    /// Step 12.
    case failure(HttpFailure)
  }
  public var outcome: Outcome
  /// Step 9: so long after the request is sent.
  public var delayMs: Int64

  public init(_ outcome: Outcome, delayMs: Int64 = 0) {
    self.outcome = outcome
    self.delayMs = delayMs
  }
}

/// Where the elevation tiles of a scenario come from (STEPS 4.3). Package 07 adds the terrains of
/// steps 20 to 22.
public protocol TerrainSource: Sendable {
  /// The server's answer for a tile: 200 with a WebP, 404, or 500 for a tile with a gap. Throws when
  /// a scenario's terrain has no such tile, which fails the scenario.
  func tile(_ key: TileKey) throws -> (status: Int, body: Data)
}

/// A plain at one height: every tile has the same body.
public struct PlainTerrain: TerrainSource {
  private let body: Data
  public init(height: Double) { body = TileImages.elevation { _, _ in height } }
  public func tile(_ key: TileKey) throws -> (status: Int, body: Data) { (200, body) }
}

/// The three simulated servers of SRC-1 (STEPS 4.2) with the defaults of 4.1. The rules of STEPS 6.2
/// (package 06) hook in as `rules`; the terrain is `terrain`. Trust-critical (QA-8).
///
/// Every decision is taken when the request is sent, but for a held one, which is decided again when
/// it is released.
public final class Servers {
  /// Changes the default answer of a request; the first argument is the request. Later packages set
  /// it once per world.
  public var rules: (@MainActor (LoggedRequest, ServerAnswer) throws -> ServerAnswer)?
  public var terrain: any TerrainSource = Servers.plain
  /// Every map tile's body where no rule says otherwise: opaque white, 256 × 256 px.
  public static let whiteTile = TileImages.map(red: 255, green: 255, blue: 255)
  /// STEPS 4.1: 500 m everywhere.
  public static let plain = PlainTerrain(height: 500)
  static let noPlaces = Data(#"{"type":"FeatureCollection","features":[]}"#.utf8)

  /// An answer on its way, in the order of the requests' sending.
  struct Delivery {
    var request: LoggedRequest
    var due: Instant
    var outcome: ServerAnswer.Outcome
  }
  private(set) var underway: [Delivery] = []
  /// The requests that steps 10 and 11 hold.
  private(set) var held: [LoggedRequest] = []

  public init() {}

  /// STEPS 4.1, before any rule.
  public func defaultAnswer(_ r: LoggedRequest) throws -> ServerAnswer {
    var headers = ["Access-Control-Allow-Origin": "*"]
    switch (r.server, r.subject) {
    case (.maps, .tile):
      headers["Content-Type"] = "image/png"
      return ServerAnswer(.answer(status: 200, headers: headers, body: Self.whiteTile))
    case (.elevation, .tile(_, let key)):
      headers["Content-Type"] = "image/webp"
      let (status, body) = try terrain.tile(key)
      return ServerAnswer(.answer(status: status, headers: headers, body: body))
    case (.search, .search):
      headers["Content-Type"] = "application/json"
      headers["Cache-Control"] = "max-age=3600"
      return ServerAnswer(.answer(status: 200, headers: headers, body: Self.noPlaces))
    default:
      return ServerAnswer(.answer(status: 404, headers: headers, body: Data()))
    }
  }

  /// Takes a request at its sending; gives whether a connection stands without an answer.
  @MainActor
  func take(_ r: LoggedRequest, connectivity: ConnectivityState, now: Instant) throws -> Bool {
    switch connectivity {
    case .offline: underway.append(Delivery(request: r, due: now, outcome: .failure(.offline)))
    case .withoutInternet: underway.append(Delivery(request: r, due: now, outcome: .failure(.network)))
    case .online, .onlineThroughMobileData: return try decide(r, now: now)
    }
    return false
  }

  @MainActor
  private func decide(_ r: LoggedRequest, now: Instant) throws -> Bool {
    let plain = try defaultAnswer(r)
    let answer = try rules?(r, plain) ?? plain
    switch answer.outcome {
    case .silence, .refused:
      held.append(r)
      return answer.outcome == .silence
    default:
      underway.append(Delivery(request: r, due: now + answer.delayMs, outcome: answer.outcome))
      return false
    }
  }

  /// Step 13: the held requests of a server are answered now, by the rules as they are now. A rule
  /// that still says nothing keeps the request held, unless it is the holding itself: package 06's
  /// rules leave steps 10 and 11 out while `isReleasing`.
  @MainActor
  public func release(_ server: Server, now: Instant) throws {
    let released = held.filter { $0.server == server }
    held.removeAll { $0.server == server }
    isReleasing = true
    defer { isReleasing = false }
    for r in released { _ = try decide(r, now: now) }
  }
  public private(set) var isReleasing = false

  /// The next instant at which an answer is due.
  var nextDue: Instant? { underway.map(\.due).min() }

  /// The first answer that is due at `now`, by the order in which the requests were sent.
  func takeDue(at now: Instant) -> Delivery? {
    let due = underway.indices.filter { underway[$0].due <= now }
    guard let first = due.min(by: { underway[$0].request.index < underway[$1].request.index }) else { return nil }
    return underway.remove(at: first)
  }

  /// The app has given the request up, or its process has ended.
  func drop(_ index: Int) {
    underway.removeAll { $0.request.index == index }
    held.removeAll { $0.index == index }
  }
}

/// The images of the simulated servers.
public enum TileImages {
  /// A Terrarium tile (TERR-1), 512 × 512 px, lossless and without alpha: `height(x, y)` in metres at
  /// each pixel, rounded to the nearest 1/256 m.
  public static func elevation(_ height: (Int, Int) -> Double) -> Data {
    let side = 512
    var rgb = [UInt8](repeating: 0, count: side * side * 3)
    var i = 0
    for y in 0..<side {
      for x in 0..<side {
        let v = Int(((height(x, y) + 32768) * 256).rounded())
        rgb[i] = UInt8(truncatingIfNeeded: v >> 16)
        rgb[i + 1] = UInt8(truncatingIfNeeded: v >> 8)
        rgb[i + 2] = UInt8(truncatingIfNeeded: v)
        i += 3
      }
    }
    return webp(rgb, width: side, height: side)
  }

  /// A lossless WebP of an image.
  public static func webp(_ rgb: [UInt8], width: Int, height: Int) -> Data {
    var output: UnsafeMutablePointer<UInt8>?
    let size = WebPEncodeLosslessRGB(rgb, Int32(width), Int32(height), Int32(width * 3), &output)
    guard let output, size > 0 else { return Data() }
    defer { WebPFree(output) }
    return Data(bytes: output, count: size)
  }

  /// A map tile of one colour.
  public static func map(red: UInt8, green: UInt8, blue: UInt8, side: Int = 256) -> Data {
    let pixel = [red, green, blue]
    return png((0..<side * side).flatMap { _ in pixel }, width: side, height: side)
  }

  /// An opaque sRGB PNG with 8 bits per channel.
  public static func png(_ rgb: [UInt8], width: Int, height: Int) -> Data {
    var rows: [UInt8] = []
    rows.reserveCapacity((width * 3 + 1) * height)
    for y in 0..<height {
      rows.append(0)
      rows += rgb[(y * width * 3)..<((y + 1) * width * 3)]
    }
    var file = Data([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    func chunk(_ type: String, _ body: [UInt8]) {
      let typed = Array(type.utf8) + body
      file.append(contentsOf: bigEndian(UInt32(body.count)) + typed + bigEndian(crc32(typed)))
    }
    chunk("IHDR", bigEndian(UInt32(width)) + bigEndian(UInt32(height)) + [8, 2, 0, 0, 0])
    chunk("sRGB", [0])
    chunk("IDAT", zlib(rows, row: width * 3 + 1))
    chunk("IEND", [])
    return file
  }

  private static func bigEndian(_ n: UInt32) -> [UInt8] {
    [UInt8(n >> 24), UInt8(n >> 16 & 0xff), UInt8(n >> 8 & 0xff), UInt8(n & 0xff)]
  }

  private static func crc32(_ bytes: [UInt8]) -> UInt32 {
    let table = (0..<256).map { n -> UInt32 in
      (0..<8).reduce(UInt32(n)) { c, _ in c & 1 == 1 ? 0xedb8_8320 ^ (c >> 1) : c >> 1 }
    }
    return ~bytes.reduce(~UInt32(0)) { table[Int(($0 ^ UInt32($1)) & 0xff)] ^ ($0 >> 8) }
  }

  /// A zlib stream with the fixed Huffman code and runs that repeat the row before: small for tiles
  /// of flat colours, and valid for every image.
  private static func zlib(_ bytes: [UInt8], row: Int) -> [UInt8] {
    var out: [UInt8] = [0x78, 0x01]
    var bits: UInt32 = 0
    var filled = 0
    func put(_ value: Int, _ count: Int) {
      bits |= UInt32(value) << filled
      filled += count
      while filled >= 8 {
        out.append(UInt8(bits & 0xff))
        bits >>= 8
        filled -= 8
      }
    }
    /// Huffman codes go in from their highest bit.
    func code(_ value: Int, _ count: Int) {
      for i in (0..<count).reversed() { put(value >> i & 1, 1) }
    }
    func symbol(_ s: Int) {
      switch s {
      case ..<144: code(0x30 + s, 8)
      case ..<256: code(0x190 + s - 144, 9)
      case ..<280: code(s - 256, 7)
      default: code(0xc0 + s - 280, 8)
      }
    }
    // The code of the distance of one row (RFC 1951, 3.2.5); a row has more than 4 bytes here.
    let extraBits = (Int.bitWidth - 1 - (row - 1).leadingZeroBitCount) - 1
    let distance = 2 * (extraBits + 1) + ((row - 1) >> extraBits & 1)
    let extra = (row - 1) & ((1 << extraBits) - 1)
    let longest = 258
    put(1, 1)
    put(1, 2)
    var i = 0
    while i < bytes.count {
      var run = 0
      if i >= row {
        while run < longest, i + run < bytes.count, bytes[i + run] == bytes[i + run - row] { run += 1 }
      }
      if run == longest {
        symbol(285)
        code(distance, 5)
        put(extra, extraBits)
        i += longest
      } else {
        symbol(Int(bytes[i]))
        i += 1
      }
    }
    symbol(256)
    if filled > 0 { put(0, 8 - filled) }
    var (a, b): (UInt32, UInt32) = (1, 0)
    for byte in bytes {
      a = (a + UInt32(byte)) % 65521
      b = (b + a) % 65521
    }
    return out + bigEndian(b << 16 | a)
  }
}
