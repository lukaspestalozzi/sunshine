// Draws any element by its role with the primitives of `Look/`. The screens use it until each has
// its own views (design D4.7).
import SunshinePresentation
import SwiftUI

struct ElementView: View {
  let element: Element

  init(_ element: Element) {
    self.element = element
  }

  var body: some View {
    if let field = element as? FieldElement {
      ElementField(field)
    } else if let slider = element as? SliderElement {
      ElementSlider(slider)
    } else if let line = element as? LinkLineElement {
      ElementLinkLine(line)
    } else if let row = element as? RowElement {
      ElementRow(row)
    } else {
      byRole
    }
  }

  @ViewBuilder private var byRole: some View {
    switch element.role {
    case .toggle: ElementToggle(element)
    case .option: ElementOption(element)
    case .button, .link:
      if element.children.isEmpty {
        ElementButton(element)
      } else {
        ElementPartsButton(element) { children }
      }
    case .heading: ElementText(element, .heading)
    // What is drawn has no text: a mark stands for it, so that it can be seen and found.
    case .image: ElementSwatch(element: element, colour: Palette.slate)
    case .text, .field, .slider:
      if element.children.isEmpty {
        ElementText(element)
      } else {
        ElementGroup(element) { children }
      }
    case .page, .dialog, .group, .choiceGroup, .adjustable:
      ElementGroup(element) { children }
    }
  }

  /// The element's own text, then its children.
  private var children: some View {
    VStack(alignment: .leading, spacing: CGFloat(Metrics.lineGap)) {
      if !element.text.isEmpty {
        Text(element.text).typeset(.body)
      }
      ElementViews(elements: element.children)
    }
  }
}

/// Elements one after another.
struct ElementViews: View {
  let elements: [Element]

  var body: some View {
    ForEach(Array(elements.enumerated()), id: \.offset) { child in
      ElementView(child.element)
    }
  }
}
