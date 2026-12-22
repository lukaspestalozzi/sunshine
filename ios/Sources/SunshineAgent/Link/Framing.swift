import Foundation
import Synchronization

/// How a message travels (design D6.2): a frame is the length of the JSON and the number of blobs,
/// the JSON, and then each blob with its length. Lengths are 4 bytes, big-endian. A `Blob` in a
/// message is written in the JSON as its index, so that tiles and pixels never become text.
public enum Framing {
  /// No message of the harness is longer: a longer length means that the stream is out of step.
  public static let longest = 1 << 28

  public static func encode<T: Encodable>(_ message: T) throws -> Data {
    let blobs = BlobList()
    let encoder = JSONEncoder()
    encoder.userInfo[.blobs] = blobs
    encoder.nonConformingFloatEncodingStrategy = .convertToString(
      positiveInfinity: "inf", negativeInfinity: "-inf", nan: "nan")
    let json = try encoder.encode(message)
    var frame = Data()
    frame.append(length: json.count)
    frame.append(length: blobs.all.count)
    frame.append(json)
    for blob in blobs.all {
      frame.append(length: blob.count)
      frame.append(blob)
    }
    return frame
  }

  static func decode<T: Decodable>(_ type: T.Type, json: Data, blobs: [Data]) throws -> T {
    let decoder = JSONDecoder()
    decoder.userInfo[.blobs] = BlobList(blobs)
    decoder.nonConformingFloatDecodingStrategy = .convertFromString(
      positiveInfinity: "inf", negativeInfinity: "-inf", nan: "nan")
    return try decoder.decode(type, from: json)
  }

  /// Reads one frame through `read`, which gives exactly so many bytes or throws.
  static func read<T: Decodable>(_ type: T.Type, _ read: (Int) throws -> Data) throws -> T {
    let head = try read(8)
    let json = try read(try head.length(at: 0))
    var blobs: [Data] = []
    for _ in 0..<(try head.length(at: 4)) { blobs.append(try read(try read(4).length(at: 0))) }
    return try decode(type, json: json, blobs: blobs)
  }
}

/// The blobs of the message in work.
private final class BlobList: Sendable {
  private let blobs: Mutex<[Data]>
  init(_ blobs: [Data] = []) { self.blobs = Mutex(blobs) }
  var all: [Data] { blobs.withLock { $0 } }
  /// Gives the blob's index.
  func add(_ blob: Data) -> Int {
    blobs.withLock {
      $0.append(blob)
      return $0.count - 1
    }
  }
}

extension CodingUserInfoKey {
  fileprivate static let blobs = CodingUserInfoKey(rawValue: "sunshine.blobs")!
}

extension Blob: Codable {
  public func encode(to encoder: any Encoder) throws {
    var container = encoder.singleValueContainer()
    guard let list = encoder.userInfo[.blobs] as? BlobList else { return try container.encode(data) }
    try container.encode(list.add(data))
  }

  public init(from decoder: any Decoder) throws {
    let container = try decoder.singleValueContainer()
    guard let list = decoder.userInfo[.blobs] as? BlobList else {
      data = try container.decode(Data.self)
      return
    }
    let index = try container.decode(Int.self)
    let all = list.all
    guard all.indices.contains(index) else {
      throw DecodingError.dataCorruptedError(in: container, debugDescription: "no blob \(index)")
    }
    data = all[index]
  }
}

extension Data {
  fileprivate mutating func append(length: Int) {
    let n = UInt32(length)
    append(contentsOf: [UInt8(n >> 24), UInt8(n >> 16 & 0xff), UInt8(n >> 8 & 0xff), UInt8(n & 0xff)])
  }

  fileprivate func length(at offset: Int) throws -> Int {
    let bytes = self.dropFirst(offset).prefix(4)
    guard bytes.count == 4 else { throw LinkError.broken("a frame ends in its head") }
    let n = bytes.reduce(0) { $0 << 8 | Int($1) }
    guard n <= Framing.longest else { throw LinkError.broken("a frame of \(n) bytes") }
    return n
  }
}
