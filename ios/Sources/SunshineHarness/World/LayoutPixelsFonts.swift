import Foundation
import SunshineAgent

/// The characters of a TrueType or OpenType font, read from its `cmap` table (step 232). Package 12.
/// Trust-critical (QA-8).
struct FontCharacters: Sendable {
  /// Groups of characters that the font maps to a glyph of its own, not to its glyph 0, the one for a
  /// character that is missing.
  private(set) var glyphs: [UInt32: UInt32] = [:]

  func hasGlyph(for c: Unicode.Scalar) -> Bool { glyphs[c.value] != nil }

  init(_ font: Data) throws {
    let file = Reader(bytes: [UInt8](font))
    let tables = Int(try file.u16(4))
    var cmap: Int?
    for i in 0..<tables where try file.tag(12 + 16 * i) == "cmap" { cmap = Int(try file.u32(12 + 16 * i + 8)) }
    guard let cmap else { throw StepError("the font has no cmap table") }
    var isRead = false
    for i in 0..<Int(try file.u16(cmap + 2)) {
      let record = cmap + 4 + 8 * i
      let (platform, encoding) = (try file.u16(record), try file.u16(record + 2))
      // Unicode, and Windows' two encodings of it.
      guard platform == 0 || platform == 3 && (encoding == 1 || encoding == 10) else { continue }
      let table = cmap + Int(try file.u32(record + 4))
      switch try file.u16(table) {
      case 4: try readSegments(file, table)
      case 6: try readRun(file, table)
      case 12: try readGroups(file, table)
      default: continue
      }
      isRead = true
    }
    guard isRead else { throw StepError("the font's cmap table has no Unicode part that can be read") }
  }

  private mutating func add(_ character: Int, _ glyph: Int) {
    if glyph != 0 { glyphs[UInt32(character)] = UInt32(glyph) }
  }

  /// Format 4: segments of the characters up to U+FFFF.
  private mutating func readSegments(_ file: Reader, _ table: Int) throws {
    let doubled = Int(try file.u16(table + 6))
    let (ends, starts) = (table + 14, table + 16 + doubled)
    let (deltas, ranges) = (starts + doubled, starts + 2 * doubled)
    for s in stride(from: 0, to: doubled, by: 2) {
      let (start, end) = (Int(try file.u16(starts + s)), Int(try file.u16(ends + s)))
      let (delta, range) = (Int(try file.u16(deltas + s)), Int(try file.u16(ranges + s)))
      guard start <= end else { throw StepError("a segment of the font's cmap table ends before it starts") }
      for c in start...end where c != 0xffff {
        if range == 0 {
          add(c, (c + delta) & 0xffff)
        } else {
          let glyph = Int(try file.u16(ranges + s + range + 2 * (c - start)))
          if glyph != 0 { add(c, (glyph + delta) & 0xffff) }
        }
      }
    }
  }

  /// Format 6: one run of characters.
  private mutating func readRun(_ file: Reader, _ table: Int) throws {
    let first = Int(try file.u16(table + 6))
    for i in 0..<Int(try file.u16(table + 8)) { add(first + i, Int(try file.u16(table + 10 + 2 * i))) }
  }

  /// Format 12: groups of all of Unicode.
  private mutating func readGroups(_ file: Reader, _ table: Int) throws {
    for i in 0..<Int(try file.u32(table + 12)) {
      let group = table + 16 + 12 * i
      let (start, end) = (Int(try file.u32(group)), Int(try file.u32(group + 4)))
      let glyph = Int(try file.u32(group + 8))
      guard start <= end, end <= 0x10ffff else { throw StepError("a group of the font's cmap table is no range") }
      for c in start...end { add(c, glyph + c - start) }
    }
  }

  private struct Reader {
    let bytes: [UInt8]
    func u16(_ at: Int) throws -> UInt16 {
      guard at >= 0, at + 2 <= bytes.count else { throw StepError("the font's file ends too early") }
      return UInt16(bytes[at]) << 8 | UInt16(bytes[at + 1])
    }
    func u32(_ at: Int) throws -> UInt32 { UInt32(try u16(at)) << 16 | UInt32(try u16(at + 2)) }
    func tag(_ at: Int) throws -> String {
      guard at + 4 <= bytes.count else { throw StepError("the font's file ends too early") }
      return String(decoding: bytes[at..<(at + 4)], as: UTF8.self)
    }
  }
}

extension World {
  /// The characters of a text that no bundled font file of the family has (step 232). The app says
  /// which files draw the family's characters; the driver reads them where the app takes them from.
  func charactersWithoutGlyph(_ text: String, in family: String) async throws -> [Unicode.Scalar] {
    guard case .texts(let files) = try await device.side.read(.other(name: "typeface-files", values: [family])) else {
      throw StepError("the app bundles no typeface `\(family)`")
    }
    let fonts = try files.map { try FontCharacters(try DriverFiles.data("ios/App/Resources/Fonts/\($0)")) }
    var missing: [Unicode.Scalar] = []
    for c in text.unicodeScalars where !missing.contains(c) && !fonts.contains(where: { $0.hasGlyph(for: c) }) {
      missing.append(c)
    }
    return missing
  }
}
