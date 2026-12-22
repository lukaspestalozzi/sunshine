// The primitives that show text: a text or a heading, and a line with links (design D4.7). Text wraps
// and is never cut (LOOK-5).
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

/// A line of text with its links, each at least 24 pt high to touch. A link is underlined Ink.
struct ElementLinkLine: View {
  let element: LinkLineElement
  let style: TypeStyle

  init(_ element: LinkLineElement, _ style: TypeStyle = .small) {
    self.element = element
    self.style = style
  }

  var body: some View {
    if element.isShown {
      Text(line)
        .typeset(style)
        .lineSpacing(CGFloat(style.linkSpacing))
        .drawn(in: .plain)
        .tint(Color(Palette.ink))
        .fixedSize(horizontal: false, vertical: true)
        .environment(
          \.openURL,
          OpenURLAction { url in
            element.onOpen?(url.absoluteString)
            return .handled
          }
        )
        .described(by: element)
    }
  }

  private var line: AttributedString {
    var line = AttributedString()
    for piece in element.pieces {
      var part = AttributedString(piece.text)
      if let url = piece.address.flatMap({ URL(string: $0) }) {
        part.link = url
        part.underlineStyle = .single
      }
      line += part
    }
    return line
  }
}
