import SunshineAgent
import SunshineCore
import Testing

@testable import SunshineHarness

@Suite("Texts with placeholders")
struct ElementsA11yTextTests {
  func values(_ pattern: String, _ text: String) -> [String]? {
    TextPattern(pattern).reading(of: text)?.map(\.text)
  }

  @Test("the literal parts bind, and a placeholder takes one character or more")
  func reading() {
    #expect(values("Sunshine <a>–<b>", "Sunshine 10:09–14:51") == ["10:09", "14:51"])
    #expect(values("Sunshine <a>", "Sunshine ") == nil)
    #expect(values("<a>, <b>", "1, 2, 3") == ["1", "2, 3"])
    #expect(values("no placeholder", "no placeholder") == [])
    #expect(values("no placeholder", "no placeholder.") == nil)
    #expect(TextPattern("<a> <b> <a>").names == ["a", "b"])
  }

  @Test("another reading is tried when a value is not accepted")
  func backtracking() {
    let found = TextPattern("<a>, <b>").reading(of: "1, 2, 3") { name, text in name != "b" || text == "3" }
    #expect(found?.map(\.text) == ["1, 2", "3"])
  }

  @Test("many placeholders in a long text end soon")
  func noExplosion() {
    let pattern = TextPattern(String(repeating: "<a> ", count: 12) + "end")
    #expect(pattern.reading(of: String(repeating: "a ", count: 300)) == nil)
  }

  @Test("letters are compared code point by code point")
  func codePoints() {
    #expect(values("Mürren", "Mu\u{308}rren") == nil)
    #expect(!isSameText("é", "e\u{301}") && isSameText("é", "é"))
  }

  @Test(
    "the values of step 103",
    arguments: [
      ("any time", "", "23:59", "24:00"), ("any number", "", "-3.5", "3,5"), ("any whole number", "", "12", "12.0"),
      ("any duration", "", "8 h 25 min", "8"), ("at least 1", "", "1", "0.9"), ("at most -3.5", "", "−3.5", "-3.4"),
      ("00:01", "±3 min", "23:58", "23:57"), ("12", "±1", "13", "13.1"), ("200", "±10 %", "180", "179"),
      ("0.3", "±0.1", "0.4", "0.41"), ("568", "", "568", "568.0"), ("14:51", "", "14:51", "14:52"),
    ])
  func checks(_ row: (value: String, tolerance: String, good: String, bad: String)) throws {
    let check = try PlaceholderCheck(value: row.value, tolerance: row.tolerance)
    #expect(check.accepts(row.good) && !check.accepts(row.bad))
  }

  @Test("a tolerance that does not fit its value is refused")
  func wrongTolerance() {
    #expect(throws: StepError.self) { try PlaceholderCheck(value: "12:00", tolerance: "±3") }
    #expect(throws: StepError.self) { try PlaceholderCheck(value: "12", tolerance: "±3 min") }
    #expect(throws: StepError.self) { try PlaceholderCheck(value: "any time", tolerance: "±3") }
    #expect(throws: StepError.self) {
      try PlaceholderCheck.table([["placeholder", "value"], ["x", "1"]], for: TextPattern("<y>"))
    }
  }
}

@Suite("Addresses as the URL standard writes them")
struct ElementsA11yAddressTests {
  @Test(
    arguments: [
      ("https://opentopomap.org", "https://opentopomap.org/"),
      ("HTTPS://OpenTopoMap.ORG:443/About", "https://opentopomap.org/About"),
      ("http://example.org:8080", "http://example.org:8080/"),
      ("https://example.org/a/../b/./c/..", "https://example.org/b/"),
      ("https://example.org/a b?q=ü \"#x y", "https://example.org/a%20b?q=%C3%BC%20%22#x%20y"),
      ("https://example.org?q", "https://example.org/?q"), ("https://example.org/%41", "https://example.org/%41"),
      ("mailto:A@Example.org", "mailto:A@Example.org"),
    ])
  func written(_ pair: (String, String)) { #expect(WebAddress.written(pair.0) == pair.1) }

  @Test("nothing else is the same")
  func different() {
    #expect(!WebAddress.isSame("https://example.org/a", "https://example.org/a/"))
    #expect(!WebAddress.isSame("https://example.org", "http://example.org"))
    #expect(!WebAddress.isSame("https://example.org/A", "https://example.org/a"))
  }
}

@Suite("What the element checks find in a snapshot")
struct ElementsA11yScreenTests {
  func element(
    _ id: String, _ role: String, _ text: String = "", _ frame: (Double, Double, Double, Double) = (0, 0, 100, 40),
    children: [Int] = []
  ) -> ElementSnapshot {
    var e = ElementSnapshot()
    (e.id, e.role, e.text, e.name, e.children) = (id, role, text, text, children)
    e.frame = ScreenRect(x: frame.0, y: frame.1, width: frame.2, height: frame.3)
    return e
  }

  @Test("an entry's parts stand on it and do not cover it; a card that overlaps it does")
  func covered() {
    var all = [
      element("", "window", "", (0, 0, 400, 800), children: [1]),
      element("map-screen", "page", "", (0, 0, 400, 800), children: [2, 3, 4]),
      element("pill", "button", "", (10, 60, 200, 48)), element("pill-text", "text", "46°", (20, 70, 100, 20)),
      element("card", "text", "A notice", (150, 100, 100, 40)),
    ]
    #expect(Snapshot(all).hiddenPart(of: 2, placed: nil) == "#card lies over it")
    all[4].frame.y = 108
    #expect(Snapshot(all).hiddenPart(of: 2, placed: nil) == nil)
    all[2].isUncovered = false
    #expect(Snapshot(all).hiddenPart(of: 2, placed: nil) == "another element covers it")
  }

  @Test("what has scrolled out of its list covers nothing; what a list shows does")
  func scrolledOut() {
    var all = [
      element("", "window", "", (0, 0, 400, 800), children: [1]),
      element("map-screen", "page", "", (0, 0, 400, 800), children: [2, 3]),
      element("date-button", "button", "", (10, 480, 200, 50)),
      element("", "group", "", (0, 600, 400, 200), children: [4]),
      element("details", "group", "", (10, 300, 380, 500)),
    ]
    all[3].scroll = ElementSnapshot.Scroll(offset: 300, contentHeight: 500, visibleHeight: 200)
    #expect(Snapshot(all).hiddenPart(of: 2, placed: nil) == nil)
    all[2].frame.y = 580
    #expect(Snapshot(all).hiddenPart(of: 2, placed: nil) == "#details lies over it")
  }

  @Test("on the model a row of the map screen has no place, but a dialog still lies over it")
  func rows() {
    var all = [
      element("", "window", "", (0, 0, 400, 800), children: [1]),
      element("map-screen", "page", "", (0, 0, 400, 800), children: [2]),
      element("pill", "button", "", (0, 900, 400, 44)),
    ]
    #expect(Snapshot(all).hiddenPart(of: 2, placed: [0]) == nil)
    #expect(Snapshot(all).hiddenPart(of: 2, placed: nil) != nil)
    all.append(element("date-dialog", "dialog", "", (0, 0, 400, 88)))
    all[0].children = [1, 3]
    #expect(Snapshot(all).hiddenPart(of: 2, placed: [0]) == "#date-dialog lies over it")
  }

  @Test("lines: an element's own ones once, then those of what it holds")
  func lines() {
    var all = [
      element("box", "group", "", children: [1, 2]), element("a", "text", "One  1"), element("b", "text", "Two"),
    ]
    #expect(Snapshot(all).lines(of: 0) == ["One 1", "Two"])
    all[0].lines = ["One 1", "Two"]
    #expect(Snapshot(all).lines(of: 0) == ["One 1", "Two"])
  }

  @Test("the clock's wheels, and a third one's halves")
  func wheels() {
    var all = [element("time-dialog", "dialog", "", children: [1, 2, 3])]
    for (x, value) in [(200.0, "30 minutes"), (100, "15 o’clock"), (300, "PM")] {
      var wheel = element("", "adjustable control", "", (x, 0, 80, 200))
      wheel.value = value
      all.append(wheel)
    }
    #expect(Snapshot(all).wheels(in: 0) == ["15 o’clock", "30 minutes", "PM"] && Snapshot(all).offersHalves(in: 0))
    all[3].isShown = false
    #expect(!Snapshot(all).offersHalves(in: 0) && Snapshot(all).wheels(in: 0).count == 2)
  }

  @Test("the keys of the keyboard are no controls of the screen")
  func controls() throws {
    let all = [
      element("", "window", children: [1, 2]), element("search-field", "text field", "Search"),
      element("", "keyboard", children: [3]), element("", "button", "q"),
    ]
    #expect(try Snapshot(all).controls(otherThan: [.id("search-field")]).isEmpty)
    #expect(try Snapshot(all).controls(otherThan: []) == ["the text field #search-field"])
  }
}
