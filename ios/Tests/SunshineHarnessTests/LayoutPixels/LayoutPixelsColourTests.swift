import Foundation
import SunshineAgent
import SunshinePresentation
import Testing

@testable import SunshineHarness

@Suite("Colours read from pixels")
struct LayoutPixelsColourTests {
  let paper = Colour8(255, 255, 255)
  let ink = Colour8(20, 32, 43)

  /// Counts of colours as one row of pixels.
  func row(_ parts: [(Colour8, Int)]) -> Pixels {
    let all = parts.flatMap { Array(repeating: $0.0, count: $0.1) }
    return Pixels(width: all.count, height: 1, colours: all)
  }
  func mix(_ a: Colour8, _ b: Colour8, _ share: Double) -> Colour8 {
    let c = zip(a.channels, b.channels).map { Int((Double($0) + (Double($1) - Double($0)) * share).rounded()) }
    return Colour8(c[0], c[1], c[2])
  }

  @Test("WCAG's contrast")
  func contrast() {
    #expect(abs(Colour8(0, 0, 0).contrast(paper) - 21) < 1e-9)
    // The threshold colours of WCAG's own understanding: #767676 on white is 4.54.
    #expect(abs(Colour8(0x76, 0x76, 0x76).contrast(paper) - 4.54) < 0.01)
  }

  @Test("a text whose strokes are thinner than a pixel still gives its darkest blend")
  func foreground() throws {
    let text = row([(paper, 1000), (ink, 30), (mix(paper, ink, 0.5), 80), (mix(paper, ink, 0.2), 90)])
    #expect(try text.background() == paper && text.foreground() == ink)
    let thin = mix(paper, ink, 0.9)
    #expect(try row([(paper, 1000), (thin, 3), (mix(paper, ink, 0.5), 80)]).foreground() == thin)
  }

  @Test("an edge in another colour is left out where the text is the farther one")
  func otherEdge() throws {
    let edge = Colour8(200, 230, 255)
    #expect(try row([(paper, 1000), (ink, 30), (edge, 400)]).foreground() == ink)
  }

  @Test("on a dark ground the text is the lighter one")
  func lightOnDark() throws {
    let text = row([(ink, 500), (paper, 40), (mix(ink, paper, 0.4), 60)])
    #expect(try text.foreground() == paper)
  }

  @Test("an element of one colour has no foreground")
  func plain() throws {
    let almost = Colour8(250, 250, 250)
    #expect(throws: StepError.self) { try row([(paper, 100), (almost, 10)]).foreground() }
  }

  @Test("bytes that are no such block are refused")
  func block() throws {
    let good = PixelBlock(width: 1, height: 2, scale: 1, rgba: Blob(Data([1, 2, 3, 255, 4, 5, 6, 255])))
    #expect(try Pixels(good).colours == [Colour8(1, 2, 3), Colour8(4, 5, 6)])
    let short = PixelBlock(width: 2, height: 2, scale: 1, rgba: good.rgba)
    #expect(throws: StepError.self) { try Pixels(short) }
  }
}

@Suite("The hatching")
struct LayoutPixelsHatchingTests {
  let fog = Colour8(0xE1, 0xE6, 0xEB)
  let hatch = Colour8(0x66, 0x71, 0x7D)

  /// 16 × 16 pt at 3 pixels per pt; `share`: how much of a place of the square, in pt, is stripe.
  func square(_ share: (Double, Double) -> Double) -> Pixels {
    let colours = (0..<(48 * 48)).map { i -> Colour8? in
      let s = share((Double(i % 48) + 0.5) / 3, (Double(i / 48) + 0.5) / 3)
      let c = zip(fog.channels, hatch.channels).map { Int((Double($0) + Double($1 - $0) * s).rounded()) }
      return Colour8(c[0], c[1], c[2])
    }
    return Pixels(width: 48, height: 48, colours: colours)
  }
  func judge(_ p: Pixels, tolerance: Int? = nil) -> String? {
    p.notHatched(hatch, on: fog, tolerance: tolerance, scale: 3)
  }

  @Test("the app's own pattern, smooth and hard, wherever it starts", arguments: [0.0, 1.3, 4, 7.7])
  func ownPattern(_ origin: Double) {
    let pattern = Hatching(originX: origin)
    let hard = square { pattern.isStripe(x: $0, y: $1) ? 1 : 0 }
    let smooth = square { x, y in
      let parts = [-1.0 / 9, 0, 1.0 / 9]
      let on = parts.flatMap { dx in parts.map { pattern.isStripe(x: x + dx, y: y + $0) } }.filter { $0 }.count
      return Double(on) / 9
    }
    #expect(judge(hard) == nil && judge(hard, tolerance: 2) == nil && judge(smooth) == nil)
    #expect(judge(smooth, tolerance: 2) != nil)
  }

  @Test("the self-test's stripes in steps of 2 pt")
  func steps() {
    let main = (0..<8).map { (2.0 * Double($0), 14 - 2.0 * Double($0)) }
    let squares = main + [(12, 14), (14, 12), (0, 2), (2, 0)]
    let p = square { x, y in squares.contains { x >= $0.0 && x < $0.0 + 2 && y >= $0.1 && y < $0.1 + 2 } ? 1 : 0 }
    #expect(judge(p) == nil)
  }

  @Test("level and upright stripes, a chequer, one colour alone and another colour are no hatching")
  func others() {
    let not = "the stripes are not diagonal"
    #expect(judge(square { $1.truncatingRemainder(dividingBy: 8) < 2 ? 1 : 0 }) == not)
    #expect(judge(square { x, _ in x.truncatingRemainder(dividingBy: 8) < 2 ? 1 : 0 }) == not)
    #expect(judge(square { (Int($0 / 4) + Int($1 / 4)) % 2 == 0 ? 1 : 0 }) == not)
    #expect(judge(square { _, _ in 0 }) == "there is no stripe")
    #expect(judge(square { _, _ in 1 }) == "there is no gap between the stripes")
    var p = square { Hatching().isStripe(x: $0, y: $1) ? 1 : 0 }
    p[10, 10] = Colour8(255, 196, 0)
    #expect(judge(p)?.hasPrefix("the pixel #FFC400 is no mix") == true)
    p[10, 10] = nil
    #expect(judge(p) == nil)
  }
}

@Suite("The characters of a font")
struct LayoutPixelsFontTests {
  func be(_ values: [Int], bytes: Int = 2) -> [UInt8] {
    values.flatMap { v in (0..<bytes).reversed().map { UInt8(v >> (8 * $0) & 0xff) } }
  }
  /// A file with a cmap table alone, whose only part is `table`.
  func font(platform: Int = 3, encoding: Int = 1, _ table: [UInt8]) -> Data {
    let head = be([0, 1, 1, 0, 0, 0]) + Array("cmap".utf8) + be([0, 28, 12 + table.count], bytes: 4)
    return Data(head + be([0, 1, platform, encoding]) + be([12], bytes: 4) + table)
  }

  @Test("format 4: a shift, an array of glyphs, and glyph 0 for what is missing")
  func segments() throws {
    let ends = [66, 98, 0xffff]
    let starts = [65, 97, 0xffff]
    // `A` and `B` by a shift, `a` and `b` by the array after the ranges: glyphs 7 and 0.
    let table = [4, 0, 0, 6, 0, 0, 0] + ends + [0] + starts + [0x10000 - 60, 0, 1] + [0, 4, 0] + [7, 0]
    let characters = try FontCharacters(font(be(table)))
    #expect(characters.glyphs == [65: 5, 66: 6, 97: 7])
  }

  @Test("format 12 and format 6")
  func groups() throws {
    let twelve = be([12, 0]) + be([0, 0, 1, 0x1F600, 0x1F602, 0], bytes: 4)
    // The group's first glyph is 0: that character is missing.
    #expect(try FontCharacters(font(platform: 0, encoding: 4, twelve)).glyphs == [0x1F601: 1, 0x1F602: 2])
    #expect(try FontCharacters(font(be([6, 0, 0, 48, 2, 3, 0]))).glyphs == [48: 3])
  }

  @Test("a file that is cut off or has no Unicode part is refused")
  func broken() {
    let good = font(be([6, 0, 0, 48, 2, 3, 4]))
    #expect(throws: StepError.self) { try FontCharacters(good.dropLast(3)) }
    #expect(throws: StepError.self) { try FontCharacters(font(platform: 1, encoding: 0, be([6, 0, 0, 48, 1, 3]))) }
    #expect(throws: StepError.self) { try FontCharacters(Data()) }
  }

  @Test("the bundled files hold the app's characters, and the marks come from their own file")
  func bundled() throws {
    let folder = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appending(
      path: "../../../App/Resources/Fonts")
    let next = try FontCharacters(try Data(contentsOf: folder.appending(path: "AtkinsonHyperlegibleNext.ttf")))
    let marks = try FontCharacters(try Data(contentsOf: folder.appending(path: Typeface.marksFile)))
    #expect("Sunshine 10:09–14:51 …°©".unicodeScalars.allSatisfy(next.hasGlyph))
    #expect("′″".unicodeScalars.allSatisfy { marks.hasGlyph(for: $0) && !next.hasGlyph(for: $0) })
    #expect(!next.hasGlyph(for: "日"))
  }
}
