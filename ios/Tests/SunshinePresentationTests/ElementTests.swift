import SunshinePresentation
import Testing

/// The visible text and the operation of elements, as the steps read and use them (STEPS 3.4, 6.10).
@MainActor
struct ElementTests {
  @Test func joinTheTextsOfTheirShownParts() {
    let row = RowElement(.detailsAltitude, .text, label: " Altitude", detail: "568  m")
    #expect(row.visibleText == "Altitude 568 m")
    row.detail.isShown = false
    #expect(row.visibleText == "Altitude")
    #expect(row.accessibleName == "Altitude")
  }

  @Test func showThePlaceholderOfAnEmptyField() {
    let field = FieldElement(.searchField, placeholder: "Search places or coordinates")
    #expect(field.visibleText == "Search places or coordinates")
    field.text = "Eiger"
    #expect(field.visibleText == "Eiger")
  }

  @Test func cutALineAtItsLinks() {
    let line = LinkLineElement(
      .attributionMap, text: AttributionLine.map.text, links: AttributionLine.map.links)
    #expect(line.pieces.map(\.text).joined() == line.text)
    #expect(
      line.pieces.map(\.text) == [
        "Map data: © ", "OpenStreetMap", " contributors, SRTM | Map style: © ", "OpenTopoMap", " (", "CC-BY-SA", ")",
      ])
    #expect(line.pieces.compactMap(\.address) == AttributionLine.map.links.map(\.address))
  }

  @Test func answerATapOnlyWhileEnabled() {
    let button = Element(.downloadButton, .button)
    var taps = 0
    button.onActivate = { taps += 1 }
    button.isEnabled = false
    button.activate()
    #expect(taps == 0)
    button.isEnabled = true
    button.activate()
    #expect(taps == 1)
  }

  @Test func holdTheRowsOfAListAsTheirChildren() {
    let list = ListElement<Element>(.searchResults)
    let hidden = Element(.unnamed, .text, text: "b")
    hidden.isShown = false
    list.rows = [Element(.unnamed, .text, text: "a"), hidden]
    #expect(list.rows.count == 2)
    #expect(list.visibleText == "a")
    #expect(list.shownTree.count == 2)
  }

  @Test func stackTheFloatingElementsAndDockThePanel() {
    let sizes: [FloatingElement: LayoutSize] = [
      .searchPill: LayoutSize(width: 300, height: 48), .overlayToggle: LayoutSize(width: 300, height: 48),
      .panel: LayoutSize(width: 393, height: 200),
    ]
    let layout = chromeLayout(
      ChromeInput(
        window: LayoutSize(width: 393, height: 852), insets: LayoutInsets(top: 59, bottom: 34), sizes: sizes))
    // 8 pt to the safe area and between them, the pill beside the Settings button's place, and the
    // panel at the window's edge (VIEW-11, decision 2).
    #expect(layout.frames[.searchPill] == LayoutRect(x: 8, y: 67, width: 321, height: 48))
    #expect(layout.frames[.overlayToggle] == LayoutRect(x: 8, y: 123, width: 300, height: 48))
    #expect(layout.frames[.panel] == LayoutRect(x: 0, y: 652, width: 393, height: 200))
    #expect(layout.frames.count == 3)
  }
}
