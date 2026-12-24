// The primitives that show text: a text or a heading, and a line with links (design D4.7), which
// `LinkText.swift` draws. Text wraps and is never cut (LOOK-5).
import SunshinePresentation
import SwiftUI

/// The visible text of an element, whatever its parts are.
struct ElementText: View {
  let element: Element
  let style: TypeStyle
  let tone: Tone

  init(_ element: Element, _ style: TypeStyle = .body, in tone: Tone = .plain) {
    self.element = element
    self.style = style
    self.tone = tone
  }

  var body: some View {
    if element.isShown {
      Text(element.visibleText)
        .typeset(style)
        .drawn(in: tone)
        .fixedSize(horizontal: false, vertical: true)
        .described(by: element)
    }
  }
}

/// A line of text with its links, each at least 24 × 24 pt to touch. A link is underlined Ink.
struct ElementLinkLine: View {
  let element: LinkLineElement
  let style: TypeStyle
  @Environment(\.dynamicTypeSize) private var textSize

  init(_ element: LinkLineElement, _ style: TypeStyle = .small) {
    self.element = element
    self.style = style
  }

  var body: some View {
    if element.isShown {
      let font = style.font(at: textSize)
      let margin = LinkLineLayout.margin(lineHeight: Double(font.lineHeight), spacing: style.linkSpacing)
      LinkText(element: element, pieces: element.pieces, font: font, spacing: style.linkSpacing)
        // The links reach over the text above and below, into the gap that stands there; the text keeps the
        // place that it has without links.
        .padding(.vertical, -CGFloat(margin))
        .fixedSize(horizontal: false, vertical: true)
    }
  }
}
