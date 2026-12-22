// What assistive technology and the tests read of an element (design D4.7, LOOK-5, LOOK-6): the
// identifier, the name, the value, the traits and the named actions. Every primitive ends with it, but
// a line with links, whose view has an element for each link (`LinkText.swift`).
import SunshinePresentation
import SwiftUI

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
    case .text, .heading, .image: true
    default: false
    }
  }

  var traits: AccessibilityTraits {
    var traits: AccessibilityTraits = []
    switch role {
    case .button, .option: traits = .isButton
    case .toggle: traits = .isToggle
    case .link: traits = .isLink
    case .heading: traits = .isHeader
    case .image: traits = .isImage
    default: break
    }
    if isSelected == true { traits.formUnion(.isSelected) }
    return traits
  }

  /// What it says beside its name: its value, or whether a switch is on. The system says the value of
  /// a field and of a slider itself.
  var spokenValue: String? { value ?? isOn.map { $0 ? "1" : "0" } }
}

extension EnvironmentValues {
  /// Whether a view is there to be measured alone, because its element has no room now (VIEW-11): then it
  /// is no element, neither for assistive technology nor for the tests.
  @Entry var isOnlyMeasured = false
}

extension View {
  /// The identifier, name, value, traits and named actions of an element.
  func described(by element: Element) -> some View { modifier(Described(element: element)) }
}

private struct Described: ViewModifier {
  let element: Element
  @Environment(\.isOnlyMeasured) private var isOnlyMeasured

  func body(content: Content) -> some View {
    if isOnlyMeasured {
      content.accessibilityHidden(true)
    } else if element.isContainer {
      content
        .accessibilityElement(children: .contain)
        .modifier(Named(name: element.name))
        .modifier(Identified(element: element))
    } else if element.isPlain {
      content
        .accessibilityElement(children: .ignore)
        .modifier(Spoken(element: element))
        .modifier(Identified(element: element))
    } else {
      content
        .modifier(Spoken(element: element))
        .modifier(Identified(element: element))
    }
  }
}

private struct Named: ViewModifier {
  let name: String?

  func body(content: Content) -> some View {
    if let name {
      content.accessibilityLabel(name)
    } else {
      content
    }
  }
}

private struct Spoken: ViewModifier {
  let element: Element

  func body(content: Content) -> some View {
    if let value = element.spokenValue {
      named(content).accessibilityValue(value)
    } else {
      named(content)
    }
  }

  private func named(_ content: Content) -> some View {
    content
      .accessibilityLabel(element.accessibleName)
      .accessibilityAddTraits(element.traits)
  }
}

/// The identifier, for elements that have one, and the first two named actions: no element has more.
private struct Identified: ViewModifier {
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
