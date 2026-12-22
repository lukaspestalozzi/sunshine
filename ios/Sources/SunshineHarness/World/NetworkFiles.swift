import Foundation
import SunshineCore

/// The bodies that the rules of STEPS 6.2 make: tiles with a defect, changed and padded tiles, and
/// the places of a search. Each is made once per scenario. Trust-critical (QA-8).
struct TileFiles {
  private enum Making: Hashable {
    case pixel(Double)
    case changed(TileKind, times: Int)
    case padded(kib: Int)
  }
  private struct Recipe: Hashable {
    var making: Making
    var from: Data
  }
  private var made: [Recipe: Data] = [:]

  private mutating func once(_ making: Making, _ from: Data, _ make: () throws -> Data) throws -> Data {
    let recipe = Recipe(making: making, from: from)
    if let file = made[recipe] { return file }
    let file = try make()
    made[recipe] = file
    return file
  }

  // MARK: Defects (step 15)

  /// The body of an answer with a defect, and whether it is an image that decodes.
  mutating func file(
    with defect: NetworkRules.Defect, for subject: RequestSubject?, plain: Data
  ) throws -> (Data, isImage: Bool) {
    let isElevation = if case .tile(.elevation, _) = subject { true } else { false }
    switch defect {
    case .unreadableBody: return (Data("This is no answer that the app can read.".utf8), false)
    case .undecodableFile:
      // The container of a WebP file whose image is none.
      let image = Data("This is no image. ".utf8)
      return (Self.riff([("VP8L", image)]), false)
    case .image(let width, let height):
      // libwebp's largest side; the simulated map tiles keep to it too.
      guard (1...16383).contains(width), (1...16383).contains(height) else {
        throw StepError("no image has \(width) × \(height) px")
      }
      guard isElevation else {
        return (TileImages.png([UInt8](repeating: 255, count: width * height * 3), width: width, height: height), true)
      }
      // 500 m at every pixel, as the plain of STEPS 4.1.
      let v = (500 + 32768) * 256
      let pixel = [UInt8(v >> 16), UInt8(v >> 8 & 0xff), UInt8(v & 0xff)]
      let rgb = [UInt8]((0..<width * height).map { _ in pixel }.joined())
      return (TileImages.webp(rgb, width: width, height: height), true)
    case .pixel(let height):
      guard (-32768..<32768).contains(height) else { throw StepError("no pixel holds a height of \(height) m") }
      let file = try once(.pixel(height), plain) {
        let heights = try Self.heights(plain)
        return TileImages.elevation { x, y in x == 0 && y == 0 ? height : heights[y * ElevationTile.side + x] }
      }
      return (file, true)
    }
  }

  // MARK: A tile that changes (step 19)

  /// The tile after so many changes: a map tile a shade darker, an elevation tile a metre higher with
  /// each.
  mutating func changed(_ body: Data, _ subject: RequestSubject, times: Int) throws -> Data {
    guard times > 0, case .tile(let kind, _) = subject else { return body }
    return try once(.changed(kind, times: times), body) {
      if kind == .map {
        // 16 shades of each colour: another image for each of 4096 changes, the first 15 of them grey.
        guard times < 4096 else { throw StepError("a map tile has no content of its own for \(times) changes") }
        let shade = { (steps: Int) in UInt8(255 - 16 * (steps % 16)) }
        return TileImages.map(
          red: shade(times), green: shade(times + times / 16), blue: shade(times + times / 256))
      }
      let heights = try Self.heights(body)
      return TileImages.elevation { x, y in heights[y * ElevationTile.side + x] + Double(times) }
    }
  }

  private static func heights(_ body: Data) throws -> [Double] {
    do {
      return try decodeElevationTile(body, key: TileKey(z: 0, x: 0, y: 0)).heights.map(Double.init)
    } catch {
      throw StepError("the terrain's tile does not decode: \(error)")
    }
  }

  // MARK: Files of a size (step 17)

  /// The same image in a file of exactly that size.
  mutating func padded(_ body: Data, toKiB kib: Int) throws -> Data {
    let size = kib * 1024
    guard body.count != size else { return body }
    return try once(.padded(kib: kib), body) {
      let file = body.starts(with: Data("RIFF".utf8)) ? Self.paddedWebP(body, to: size) : Self.paddedPNG(body, to: size)
      guard let file, file.count == size else {
        throw StepError("a tile of \(body.count) bytes cannot be made a file of \(kib) KiB")
      }
      return file
    }
  }

  /// Chunks of zeros that every reader passes over, of at most 1 MiB each, before the image's end.
  private static func paddedPNG(_ body: Data, to size: Int) -> Data? {
    let frame = 12
    let unit = 1 << 20
    let end = body.suffix(frame)
    var left = size - body.count
    guard left >= frame, end.dropFirst(4).prefix(4) == Data("IEND".utf8) else { return nil }
    let crcTable = (0..<256).map { n -> UInt32 in
      (0..<8).reduce(UInt32(n)) { c, _ in c & 1 == 1 ? 0xedb8_8320 ^ (c >> 1) : c >> 1 }
    }
    func chunk(_ length: Int) -> Data {
      // Ancillary, private and safe to copy, by the case of its letters.
      let type = Array("saNd".utf8)
      var crc = ~UInt32(0)
      for byte in type { crc = crcTable[Int((crc ^ UInt32(byte)) & 0xff)] ^ (crc >> 8) }
      for _ in 0..<length { crc = crcTable[Int(crc & 0xff)] ^ (crc >> 8) }
      return bigEndian(UInt32(length)) + Data(type) + Data(count: length) + bigEndian(~crc)
    }
    var file = Data(capacity: size)
    file.append(body.dropLast(frame))
    if left > unit + frame {
      let whole = chunk(unit - frame)
      while left > unit + frame {
        file.append(whole)
        left -= unit
      }
    }
    file.append(chunk(left - frame))
    file.append(end)
    return file
  }

  private static func bigEndian(_ n: UInt32) -> Data {
    Data([UInt8(n >> 24), UInt8(n >> 16 & 0xff), UInt8(n >> 8 & 0xff), UInt8(n & 0xff)])
  }

  /// A WebP file in the extended format, which may have chunks that readers do not know.
  private static func paddedWebP(_ body: Data, to size: Int) -> Data? {
    var chunks = Data(body.dropFirst(12))
    if chunks.starts(with: Data("VP8L".utf8)) {
      let head = [UInt8](chunks.prefix(13))
      guard head.count == 13, head[8] == 0x2f else { return nil }
      // Width and height less 1 in 14 bits each (the lossless format's header).
      let bits = head[9...12].reversed().reduce(UInt32(0)) { $0 << 8 | UInt32($1) }
      let (width, height) = (bits & 0x3fff, bits >> 14 & 0x3fff)
      let canvas = [width, height].flatMap { (side: UInt32) -> [UInt8] in
        [UInt8(side & 0xff), UInt8(side >> 8 & 0xff), UInt8(side >> 16)]
      }
      chunks = Self.chunk("VP8X", Data([0, 0, 0, 0] + canvas)) + chunks
    }
    guard chunks.starts(with: Data("VP8X".utf8)) else { return nil }
    let left = size - 12 - chunks.count - 8
    guard left >= 0, left % 2 == 0 else { return nil }
    var file = riffHead(chunks.count + 8 + left)
    file.reserveCapacity(size)
    file.append(chunks)
    file.append(chunk("saNd", Data(count: left)))
    return file
  }

  private static func riff(_ chunks: [(String, Data)]) -> Data {
    let all = chunks.reduce(into: Data()) { $0.append(chunk($1.0, $1.1)) }
    return riffHead(all.count) + all
  }

  private static func riffHead(_ count: Int) -> Data {
    Data("RIFF".utf8) + littleEndian(UInt32(count + 4)) + Data("WEBP".utf8)
  }

  private static func chunk(_ type: String, _ payload: Data) -> Data {
    Data(type.utf8) + littleEndian(UInt32(payload.count)) + payload + Data(count: payload.count % 2)
  }

  private static func littleEndian(_ n: UInt32) -> Data {
    Data([UInt8(n & 0xff), UInt8(n >> 8 & 0xff), UInt8(n >> 16 & 0xff), UInt8(n >> 24)])
  }
}

/// Photon's answers.
public enum SearchPlaces {
  private static let required = ["osm", "lat", "lon"]
  /// The columns of step 18 with the names of Photon's fields.
  private static let texts = [
    "key": "osm_key", "value": "osm_value", "type": "type", "name": "name", "street": "street",
    "housenumber": "housenumber", "city": "city", "county": "county", "state": "state", "countrycode": "countrycode",
  ]

  /// The GeoJSON of a table as step 18 has it (also step 36's): one feature per row, in the rows'
  /// order. The numbers are written as the table has them.
  public static func geoJSON(_ table: [[String]]) throws -> Data {
    guard let header = table.first else { throw StepError("the places have no table") }
    for name in required where !header.contains(name) { throw StepError("the places have no column \(name)") }
    guard Set(header).count == header.count else { throw StepError("a column is there twice") }
    for name in header where !required.contains(name) && texts[name] == nil && name != "extent" {
      throw StepError("the places have a column \(name), which step 18 does not know")
    }
    let features = try table.dropFirst().map { row in
      try feature(Dictionary(uniqueKeysWithValues: zip(header, row)), header)
    }
    return Data(#"{"type":"FeatureCollection","features":[\#(features.joined(separator: ","))]}"#.utf8)
  }

  private static func feature(_ row: [String: String], _ header: [String]) throws -> String {
    guard let osm = (row["osm"] ?? "").wholeMatch(of: /([NWR])(\d+)/) else {
      throw StepError("no OpenStreetMap id: \(row["osm"] ?? "")")
    }
    var properties = [#""osm_type":"\#(osm.1)""#, #""osm_id":\#(osm.2)"#]
    for name in header {
      guard let field = texts[name], let cell = row[name], !cell.isEmpty else { continue }
      let text = cell == "<empty>" ? "" : cell == "<blank>" ? "  " : cell
      properties.append(#""\#(field)":\#(quoted(text))"#)
    }
    if let extent = row["extent"], !extent.isEmpty {
      let edges = try extent.split(separator: ",").map { try number($0.trimmingCharacters(in: .whitespaces)) }
      guard edges.count == 4 else { throw StepError("an extent has four edges: \(extent)") }
      properties.append(#""extent":[\#(edges.joined(separator: ","))]"#)
    }
    let place = [try number(row["lon"] ?? ""), try number(row["lat"] ?? "")].joined(separator: ",")
    return #"{"type":"Feature","geometry":{"type":"Point","coordinates":[\#(place)]},"#
      + #""properties":{\#(properties.joined(separator: ","))}}"#
  }

  private static func number(_ cell: String) throws -> String {
    let plain = cell.replacing("−", with: "-")
    guard plain.wholeMatch(of: /-?\d+(\.\d+)?/) != nil else { throw StepError("not a number of degrees: `\(cell)`") }
    return plain
  }

  private static func quoted(_ text: String) -> String {
    var out = "\""
    for scalar in text.unicodeScalars {
      switch scalar {
      case "\"": out += "\\\""
      case "\\": out += "\\\\"
      case _ where scalar.value < 0x20: out += String(format: "\\u%04x", scalar.value)
      default: out.unicodeScalars.append(scalar)
      }
    }
    return out + "\""
  }
}
