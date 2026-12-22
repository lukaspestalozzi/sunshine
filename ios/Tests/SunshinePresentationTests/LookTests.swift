import Foundation
import SunshineCore
import SunshinePlatform
import SunshinePresentation
import SunshineState
import Testing

/// LOOK-1 and LOOK-5: the colours and their contrasts.
struct LookColourTests {
  @Test func areThoseOfTheSpec() {
    let table: [(Colour, UInt32)] = [
      (Palette.paper, 0xFFFFFF), (Palette.ink, 0x14202B), (Palette.slate, 0x4A5866), (Palette.sun, 0xFFC400),
      (Palette.shade, 0x3A6496), (Palette.night, 0x0E1B2C), (Palette.fog, 0xE1E6EB), (Palette.hatch, 0x66717D),
      (Palette.here, 0xD42A20), (Palette.stale, 0x8A949E),
    ]
    for (colour, hex) in table { #expect(colour == Colour(hex)) }
    #expect(Colour(0x123456).red == 0x12 && Colour(0x123456).green == 0x34 && Colour(0x123456).blue == 0x56)
  }

  @Test func measureTheContrastOfWCAG() {
    #expect(abs(Colour(0x000000).contrast(with: Colour(0xFFFFFF)) - 21) < 1e-9)
    #expect(Palette.sun.contrast(with: Palette.sun) == 1)
    // The value that the usual checkers give for this grey.
    #expect(abs(Colour(0x767676).contrast(with: Palette.paper) - 4.54) < 0.005)
  }

  @Test func giveTextItsContrast() {
    for (text, ground) in [
      (Palette.ink, Palette.paper), (Palette.slate, Palette.paper), (Palette.ink, Palette.sun),
      (Palette.ink, Palette.fog), (Palette.paper, Palette.night),
    ] {
      #expect(text.contrast(with: ground) >= 7, "\(text) on \(ground)")
    }
    // The destructive red, placeholders and disabled labels, and white on Shade.
    for (text, ground) in [
      (Palette.here, Palette.paper), (Palette.faint, Palette.paper), (Palette.paper, Palette.shade),
    ] {
      #expect(text.contrast(with: ground) >= 5, "\(text) on \(ground)")
    }
  }

  @Test(arguments: Tone.allCases)
  func giveEveryToneItsContrast(tone: Tone) {
    let grounds = tone == .onDark ? [Palette.shade, Palette.night] : [Palette.paper]
    let least = [.plain, .secondary].contains(tone) ? 7.0 : 5.0
    for ground in grounds { #expect(tone.colour.contrast(with: ground) >= least) }
  }

  /// What the overlay's scenarios expect over white (LOOK-1's and LOOK-3's scenarios).
  @Test func mixOverPaper() {
    #expect(Palette.shade.over(Palette.paper, opacity: 0.6) == Colour(0x89A2C0))
    #expect(Palette.hatch.over(Palette.paper, opacity: 0.6) == Colour(0xA3AAB1))
    #expect(Palette.fog.over(Palette.paper, opacity: 0.6) == Colour(0xEDF0F3))
  }
}

/// LOOK-2: the type, the fonts' files and the symbols' files.
struct LookFileTests {
  private static let app = URL(filePath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
    .deletingLastPathComponent().appending(path: "App")

  private static func names(_ folder: String) throws -> [String] {
    try FileManager.default.contentsOfDirectory(atPath: app.appending(path: folder).path).sorted()
  }

  @Test func setNoTextTooSmall() {
    for style in TypeStyle.allCases { #expect(style.size >= 12) }
    #expect(TypeStyle.body.size >= 16)
    #expect(TypeStyle.allCases.filter { $0.typeface == .mono } == [.mono])
  }

  @Test func makeALinkHighEnough() {
    for style in TypeStyle.allCases { #expect(style.size * Typeface.lineShare + style.linkSpacing >= 24) }
  }

  @Test func bundleEveryFontFile() throws {
    let files = Set(Typeface.allCases.flatMap(\.files))
    #expect(try Set(Self.names("Resources/Fonts")) == files)
  }

  /// The characters of the scenarios "The bundled typefaces hold the characters of the app's texts" and
  /// "… the marks of coordinates".
  @Test func holdTheCharactersOfTheApp() throws {
    let texts: [(Typeface, String)] = [
      (
        .text,
        "Sunshine 10:09–14:51, 15:11–15:52 … Offline · © OpenStreetMap | 60 % Sun & shade 2 × 3 km (CC-BY-SA) UTC+5:30"
      ),
      (.text, "46°49′05.5″ N, 8°13′39.0″ E 2'632'479, 1'170'652 −3°"), (.mono, "Timings 0123456789.5 ms %"),
    ]
    for (typeface, text) in texts {
      let fonts = try typeface.files.map {
        try FontFile(Data(contentsOf: Self.app.appending(path: "Resources/Fonts/\($0)")))
      }
      for character in text.unicodeScalars {
        #expect(fonts.contains { $0.hasGlyph(for: character.value) }, "\(typeface.rawValue): \(character)")
      }
      #expect(fonts[0].names.contains(typeface.postScriptName))
      #expect(fonts[0].names.contains(typeface.rawValue))
      #expect(fonts[1].names.contains(Typeface.marksPostScriptName))
      for font in fonts { #expect(font.lineShare == Typeface.lineShare) }
    }
  }

  @Test func bundleEverySymbolAsATemplate() throws {
    let sets = try Self.names("Assets.xcassets/Symbols").filter { $0 != "Contents.json" }
    #expect(sets == MaterialSymbol.allCases.map { "\($0.rawValue).imageset" }.sorted())
    for symbol in MaterialSymbol.allCases {
      let folder = "Assets.xcassets/Symbols/\(symbol.rawValue).imageset"
      #expect(try Self.names(folder) == ["Contents.json", "\(symbol.rawValue).svg"])
      let data = try Data(contentsOf: Self.app.appending(path: "\(folder)/Contents.json"))
      let contents = try #require(JSONSerialization.jsonObject(with: data) as? [String: Any])
      let properties = try #require(contents["properties"] as? [String: Any])
      #expect(properties["template-rendering-intent"] as? String == "template")
    }
  }
}

/// As much of a TrueType file as the tests above read.
private struct FontFile {
  private let bytes: [UInt8]
  private var tables: [String: Int] = [:]
  private(set) var names: Set<String> = []

  init(_ data: Data) throws {
    bytes = [UInt8](data)
    for i in 0..<u16(4) {
      let row = 12 + 16 * i
      tables[String(decoding: bytes[row..<row + 4], as: UTF8.self)] = u32(row + 8)
    }
    let name = try #require(tables["name"])
    let texts = name + u16(name + 4)
    for i in 0..<u16(name + 2) {
      let row = name + 6 + 12 * i
      // The Windows names, in UTF-16.
      guard u16(row) == 3 else { continue }
      let from = texts + u16(row + 10)
      let units = stride(from: from, to: from + u16(row + 8), by: 2).map { UInt16(u16($0)) }
      names.insert(String(decoding: units, as: UTF16.self))
    }
  }

  /// Ascent and descent together, as a share of the size.
  var lineShare: Double {
    guard let hhea = tables["hhea"], let head = tables["head"] else { return 0 }
    return Double(u16(hhea + 4) - (u16(hhea + 6) - 0x10000)) / Double(u16(head + 18))
  }

  /// By the segments of the format 4 that every font has.
  func hasGlyph(for character: UInt32) -> Bool {
    guard let cmap = tables["cmap"] else { return false }
    for i in 0..<u16(cmap + 2) {
      let table = cmap + u32(cmap + 4 + 8 * i + 4)
      guard u16(table) == 4 else { continue }
      let size = u16(table + 6)
      for at in stride(from: 0, to: size, by: 2) where UInt32(u16(table + 14 + at)) >= character {
        let start = u16(table + 16 + size + at)
        guard UInt32(start) <= character else { return false }
        let delta = u16(table + 16 + 2 * size + at)
        let place = table + 16 + 3 * size + at
        let offset = u16(place)
        if offset == 0 { return (Int(character) + delta) & 0xFFFF != 0 }
        return u16(place + offset + 2 * (Int(character) - start)) != 0
      }
    }
    return false
  }

  private func u16(_ i: Int) -> Int { Int(bytes[i]) << 8 | Int(bytes[i + 1]) }
  private func u32(_ i: Int) -> Int { u16(i) << 16 | u16(i + 2) }
}

/// LOOK-3: the one pattern.
struct LookHatchingTests {
  @Test func hasTwoPointsInEveryEight() {
    let hatching = Hatching()
    let n = 4000
    let across = (0..<n).filter { hatching.isStripe(x: Double($0) / Double(n) * Hatching.step * 10, y: 0) }
    #expect(abs(Double(across.count) / Double(n) - 0.25) < 0.01)
  }

  @Test func isDiagonalAndFixedToItsOrigin() {
    let hatching = Hatching(originX: 13, originY: 5)
    #expect(hatching.isStripe(x: 13, y: 5))
    #expect(hatching.isStripe(x: 20, y: -2))
    #expect(hatching.isStripe(x: 13 + Hatching.step, y: 5))
    #expect(!hatching.isStripe(x: 13 + Hatching.step / 2, y: 5))
  }

  /// The lines, drawn as wide as a stripe, are the pattern: the same points in both.
  @Test func drawsWhatItSays() {
    let hatching = Hatching(originX: -3.5, originY: 7)
    let rect = LayoutRect(x: 10, y: -4, width: 40, height: 18)
    let lines = hatching.lines(in: rect)
    for x in stride(from: rect.x + 0.13, to: rect.x + rect.width, by: 0.71) {
      for y in stride(from: rect.y + 0.17, to: rect.y + rect.height, by: 0.83) {
        let isDrawn = lines.contains { line in
          abs(line.from.x + line.from.y - (line.to.x + line.to.y)) < 1e-9
            && abs(x + y - line.to.x - line.to.y) / 2.0.squareRoot() <= Hatching.stripe / 2
        }
        #expect(isDrawn == hatching.isStripe(x: x, y: y))
      }
    }
    for line in lines { #expect(line.from.y >= 14 && line.to.y <= -4) }
    #expect(hatching.lines(in: .zero).isEmpty)
  }
}

/// LOOK-4: the motions of pages, sheets and details, which take none of the clock's time under test.
@MainActor
struct LookMotionTests {
  @Test func endsWithin300Milliseconds() {
    let fake = FakePlatform()
    let motion = Motion(fake.platform, label: "test")
    var places: [Double] = []
    var isDone = false
    motion.move(from: 0, to: 100, { places.append($0) }, then: { isDone = true })
    #expect(places.isEmpty)
    let start = fake.clock.now
    // 6 frames are 100 ms, 18 are 300 ms.
    for _ in 0..<6 { #expect(fake.clock.drawFrame()) }
    #expect(motion.isRunning)
    #expect(places.last.map { $0 > 0 && $0 < 100 } == true)
    for _ in 0..<12 { fake.clock.drawFrame() }
    #expect(places.last == 100)
    #expect(fake.clock.now == start)
    #expect(places == places.sorted())
    #expect(isDone && !motion.isRunning)
  }

  @Test func happensAtOnceWithReducedMotion() {
    let fake = FakePlatform()
    fake.system.change(reduceMotion: true)
    let motion = Motion(fake.platform, label: "test")
    var places: [Double] = []
    var isDone = false
    motion.move(from: 0, to: 1, { places.append($0) }, then: { isDone = true })
    #expect(places == [1])
    #expect(isDone && !motion.isRunning)
  }

  @Test func pulsesBetweenFullAndDimmed() {
    #expect(Motion.pulse(after: 0) == 1)
    #expect(abs(Motion.pulse(after: Motion.pulseMs / 2) - Metrics.dimmed) < 1e-9)
    #expect(abs(Motion.pulse(after: Motion.pulseMs * 3) - 1) < 1e-9)
  }

  @Test func givesWayToTheNext() {
    let fake = FakePlatform()
    let motion = Motion(fake.platform, label: "test")
    var ends: [String] = []
    motion.move(from: 0, to: 1, { _ in }, then: { ends.append("first") })
    for _ in 0..<3 { fake.clock.drawFrame() }
    motion.move(from: 1, to: 0, { _ in }, then: { ends.append("second") })
    fake.settle()
    #expect(ends == ["second"])
  }
}

/// LOOK-5: the messages that are read out.
struct LookAnnouncementTests {
  @Test func readsOutWhatIsNewOrChanged() {
    let offline = Announcement(id: .offlineNotice, text: "You are offline.")
    let zoom = Announcement(id: .overlayNotice, text: "Zoom in to see sun and shade")
    #expect(newAnnouncements([], [offline]) == ["You are offline."])
    #expect(newAnnouncements([offline], [zoom, offline]) == ["Zoom in to see sun and shade"])
    #expect(newAnnouncements([offline, zoom], [offline]).isEmpty)
    let day = Announcement(id: .overlayNotice, text: "Offline")
    #expect(newAnnouncements([zoom], [day]) == ["Offline"])
  }
}
