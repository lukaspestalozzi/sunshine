// Draws any element by its role, plainly, with what assistive technology and the tests read of it
// (design D4.7). The screens use it until each has its own views from the primitives of `Look/`.
import SunshinePresentation
import SwiftUI

struct ElementView: View {
  let element: Element

  init(_ element: Element) {
    self.element = element
  }

  var body: some View {
    if element.isShown {
      content.described(by: element)
    }
  }

  @ViewBuilder private var content: some View {
    if let field = element as? FieldElement {
      FieldView(element: field)
    } else if let slider = element as? SliderElement {
      Text(slider.stops.indices.contains(slider.index) ? slider.stops[slider.index] : "")
        .frame(minHeight: 48)
    } else if let line = element as? LinkLineElement {
      LinkLineView(element: line)
    } else if element.takesTaps {
      Button(action: { element.activate() }) { parts }
        .buttonStyle(SkeletonButtonStyle())
        .disabled(!element.isEnabled)
    } else if element.role == .image {
      // What is drawn has no text: a mark stands for it, so that it can be seen and found.
      Color.gray.frame(width: 24, height: 24)
    } else {
      parts
    }
  }

  /// The element's own symbol and text, then its children.
  private var parts: some View {
    VStack(alignment: .leading, spacing: 4) {
      if let symbol = element.symbol, element.text.isEmpty, element.children.isEmpty {
        Text(symbol)
      }
      if !element.text.isEmpty {
        Text(element.text)
      }
      ForEach(Array(element.children.enumerated()), id: \.offset) { child in
        ElementView(child.element)
      }
    }
  }
}

extension Element {
  /// Whether a tap means something by the role.
  var takesTaps: Bool {
    switch role {
    case .button, .toggle, .option, .link: true
    default: false
    }
  }

  /// Whether its children are elements of their own for assistive technology.
  var isContainer: Bool {
    switch role {
    case .page, .dialog, .group, .choiceGroup, .adjustable: true
    default: false
    }
  }

  /// Whether it is one element for assistive technology, whatever it is drawn of.
  var isPlain: Bool {
    switch role {
    case .text, .heading, .image: !(self is LinkLineElement)
    default: false
    }
  }

  var traits: AccessibilityTraits {
    var traits: AccessibilityTraits = []
    switch role {
    case .button, .option: _ = traits.insert(.isButton)
    case .toggle: _ = traits.insert(.isToggle)
    case .link: _ = traits.insert(.isLink)
    case .heading: _ = traits.insert(.isHeader)
    case .image: _ = traits.insert(.isImage)
    case .dialog: _ = traits.insert(.isModal)
    default: break
    }
    if isSelected == true { _ = traits.insert(.isSelected) }
    return traits
  }

  /// What it says beside its name: its value, or whether a switch is on.
  var spokenValue: String { value ?? isOn.map { $0 ? "1" : "0" } ?? "" }
}

extension View {
  /// The identifier, name, value, traits and named actions of an element.
  @ViewBuilder func described(by element: Element) -> some View {
    if element.isContainer {
      accessibilityElement(children: .contain)
        .modifier(ElementDescription(element: element))
    } else if element.isPlain {
      accessibilityElement(children: .ignore)
        .modifier(ElementDescription(element: element))
        .spoken(as: element)
    } else {
      // At least 48 × 48 pt for what takes taps (LOOK-5).
      frame(minWidth: element.takesTaps ? 48 : nil, minHeight: element.takesTaps ? 48 : nil)
        .modifier(ElementDescription(element: element))
        .spoken(as: element)
    }
  }

  private func spoken(as element: Element) -> some View {
    accessibilityLabel(element.accessibleName)
      .accessibilityValue(element.spokenValue)
      .accessibilityAddTraits(element.traits)
  }
}

/// The identifier, for elements that have one, and the first two named actions: no element has more.
private struct ElementDescription: ViewModifier {
  let element: Element

  func body(content: Content) -> some View {
    if element.id.isUnnamed {
      content
    } else if element.actions.count == 2 {
      content
        .accessibilityIdentifier(element.id.raw)
        .accessibilityAction(named: Text(element.actions[0])) { element.onAction?(element.actions[0]) }
        .accessibilityAction(named: Text(element.actions[1])) { element.onAction?(element.actions[1]) }
    } else {
      content.accessibilityIdentifier(element.id.raw)
    }
  }
}

private struct SkeletonButtonStyle: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    configuration.label.opacity(configuration.isPressed ? 0.6 : 1)
  }
}

/// A text field that follows its element's focus and tells it of the platform's.
private struct FieldView: View {
  @Bindable var element: FieldElement
  @FocusState private var isFocused: Bool

  var body: some View {
    TextField(element.placeholder, text: $element.typed)
      .focused($isFocused)
      .onSubmit { element.onSubmit?() }
      .onAppear { isFocused = element.isFocused }
      .onChange(of: element.isFocused) { _, focused in isFocused = focused }
      .onChange(of: isFocused) { _, focused in element.onFocus?(focused) }
      .frame(minHeight: 48)
  }
}

/// A line of text with its links.
private struct LinkLineView: View {
  let element: LinkLineElement

  var body: some View {
    Text(line)
      .environment(
        \.openURL,
        OpenURLAction { url in
          element.onOpen?(url.absoluteString)
          return .handled
        })
  }

  private var line: AttributedString {
    var line = AttributedString()
    for piece in element.pieces {
      var part = AttributedString(piece.text)
      part.link = piece.address.flatMap { URL(string: $0) }
      line += part
    }
    return line
  }
}
