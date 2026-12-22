// The primitives that take a tap (design D4.7). Each is one control, at least 48 × 48 pt to touch
// (LOOK-5), on a ground of its own, so that its whole area takes the tap.
import SunshinePresentation
import SwiftUI

/// The surface of a control.
enum ButtonLook {
  /// Ink on the Paper around it.
  case plain
  /// The primary action, and what is selected: Ink on Sun with an Ink edge (LOOK-1).
  case sun
  /// On Paper with a thin edge: over the map, and buttons beside a primary one.
  case edged
  /// Here on Paper: a deletion.
  case destructive

  fileprivate var ground: Colour { self == .sun ? Palette.sun : Palette.paper }

  fileprivate func tone(isEnabled: Bool) -> Tone {
    if !isEnabled { return .faint }
    return self == .destructive ? .destructive : .plain
  }
}

/// Draws a control and what a finger that holds it down changes.
private struct ControlStyle: ButtonStyle {
  let look: ButtonLook
  let isEnabled: Bool
  var corner = Metrics.corner

  func makeBody(configuration: Configuration) -> some View {
    let shape = RoundedRectangle(cornerRadius: corner)
    // What cannot be used is no primary action: it stands on Paper.
    let look = isEnabled || self.look != .sun ? self.look : .edged
    configuration.label
      .drawn(in: look.tone(isEnabled: isEnabled))
      .frame(minWidth: CGFloat(Metrics.touchTarget), minHeight: CGFloat(Metrics.touchTarget))
      .background(Color(look.ground))
      .clipShape(shape)
      .overlay {
        switch look {
        case .sun: shape.strokeBorder(Color(Palette.ink), lineWidth: Metrics.sunEdge)
        case .edged: shape.strokeBorder(Color(Palette.edge), lineWidth: Metrics.edge)
        case .plain, .destructive: EmptyView()
        }
      }
      .opacity(configuration.isPressed ? Metrics.pressed : 1)
  }
}

/// A button with its symbol, its text, or both. One without text says its fixed name.
struct ElementButton: View {
  let element: Element
  let look: ButtonLook
  let style: TypeStyle
  /// Less than 1 while the location button waits (LOOK-4).
  let symbolOpacity: Double

  init(_ element: Element, _ look: ButtonLook = .plain, _ style: TypeStyle = .label, symbolOpacity: Double = 1) {
    self.element = element
    self.look = look
    self.style = style
    self.symbolOpacity = symbolOpacity
  }

  var body: some View {
    if element.isShown {
      let text = element.visibleText
      Button(action: { element.activate() }) {
        HStack(spacing: CGFloat(Metrics.symbolGap)) {
          if let symbol = element.symbol {
            Symbol(symbol).opacity(symbolOpacity)
          }
          if !text.isEmpty {
            Text(text)
              .typeset(style)
              .fixedSize(horizontal: false, vertical: true)
          }
        }
        .padding(.horizontal, text.isEmpty ? 0 : CGFloat(Metrics.padding))
        .padding(.vertical, text.isEmpty ? 0 : CGFloat(Metrics.smallPadding))
      }
      .buttonStyle(ControlStyle(look: look, isEnabled: element.isEnabled))
      .disabled(!element.isEnabled)
      .described(by: element)
    }
  }
}

/// A button whose parts have test ids of their own: the search pill and an entry of the search. The
/// button lies behind its parts and takes every tap; the parts are drawn on it and stay elements that
/// a test can find. SwiftUI would make one element of a button and what its label holds. With
/// VoiceOver on, the parts are left out where the button's name says them already: the entry is then
/// one control.
struct ElementPartsButton<Parts: View>: View {
  let element: Element
  let look: ButtonLook
  let parts: () -> Parts
  @Environment(\.accessibilityVoiceOverEnabled) private var hasVoiceOver

  init(_ element: Element, _ look: ButtonLook = .plain, @ViewBuilder parts: @escaping () -> Parts) {
    self.element = element
    self.look = look
    self.parts = parts
  }

  var body: some View {
    if element.isShown {
      parts()
        .padding(.horizontal, CGFloat(Metrics.padding))
        .padding(.vertical, CGFloat(Metrics.smallPadding))
        .frame(minWidth: CGFloat(Metrics.touchTarget), minHeight: CGFloat(Metrics.touchTarget))
        .allowsHitTesting(false)
        .accessibilityHidden(hasVoiceOver && element.name == nil)
        .background {
          Button(action: { element.activate() }) {
            Color(Palette.paper)
              .opacity(0)
              .frame(maxWidth: .infinity, maxHeight: .infinity)
          }
          .buttonStyle(ControlStyle(look: look, isEnabled: element.isEnabled))
          .disabled(!element.isEnabled)
          .described(by: element)
          .accessibilitySortPriority(1)
        }
        .accessibilityElement(children: .contain)
    }
  }
}

/// An entry with a label and a value or a second line: one control or one text over the whole width
/// (STEPS 10.1).
struct ElementRow: View {
  let element: RowElement

  init(_ element: RowElement) {
    self.element = element
  }

  var body: some View {
    if element.isShown {
      if element.takesTaps {
        Button(action: { element.activate() }) {
          content
        }
        .buttonStyle(ControlStyle(look: .plain, isEnabled: element.isEnabled, corner: 0))
        .disabled(!element.isEnabled)
        .described(by: element)
      } else {
        content
          .drawn(in: .plain)
          .described(by: element)
      }
    }
  }

  private var content: some View {
    HStack(spacing: CGFloat(Metrics.symbolGap)) {
      if let symbol = element.symbol {
        Symbol(symbol)
      }
      VStack(alignment: .leading, spacing: CGFloat(Metrics.lineGap)) {
        Text(element.label.text)
          .typeset(.body)
        if element.detail.isShown, !element.detail.text.isEmpty {
          Text(element.detail.text)
            .typeset(.small)
            .drawn(in: element.isEnabled ? .secondary : .faint)
        }
      }
      .fixedSize(horizontal: false, vertical: true)
      Spacer(minLength: 0)
    }
    .padding(.horizontal, CGFloat(Metrics.padding))
    .padding(.vertical, CGFloat(Metrics.smallPadding))
  }
}

/// A switch with its label: the whole row is the control. On is Sun with an Ink edge.
struct ElementToggle: View {
  let element: Element

  init(_ element: Element) {
    self.element = element
  }

  var body: some View {
    if element.isShown {
      Button(action: { element.activate() }) {
        HStack(spacing: CGFloat(Metrics.padding)) {
          Text(element.visibleText)
            .typeset(.body)
            .multilineTextAlignment(.leading)
            .fixedSize(horizontal: false, vertical: true)
          Spacer(minLength: 0)
          track
        }
        .padding(.horizontal, CGFloat(Metrics.padding))
        .padding(.vertical, CGFloat(Metrics.smallPadding))
      }
      .buttonStyle(ControlStyle(look: .plain, isEnabled: element.isEnabled, corner: 0))
      .disabled(!element.isEnabled)
      .described(by: element)
    }
  }

  private var track: some View {
    let isOn = element.isOn == true
    let shape = RoundedRectangle(cornerRadius: CGFloat(Metrics.switchHeight / 2))
    let space = CGFloat(Metrics.switchHeight - Metrics.switchKnob) / 2
    return HStack(spacing: 0) {
      if isOn { Spacer(minLength: 0) }
      RoundedRectangle(cornerRadius: CGFloat(Metrics.switchKnob / 2))
        .foregroundStyle(Color(isOn ? Palette.ink : Palette.slate))
        .frame(width: CGFloat(Metrics.switchKnob), height: CGFloat(Metrics.switchKnob))
      if !isOn { Spacer(minLength: 0) }
    }
    .padding(space)
    .frame(width: CGFloat(Metrics.switchWidth), height: CGFloat(Metrics.switchHeight))
    .background(Color(isOn ? Palette.sun : Palette.paper))
    .clipShape(shape)
    .overlay {
      shape.strokeBorder(Color(isOn ? Palette.ink : Palette.slate), lineWidth: Metrics.sunEdge)
    }
  }
}

/// A segment of a toggle or an option of a dialog: the chosen one is Sun with an Ink edge.
struct ElementOption: View {
  let element: Element
  /// A segment is as wide as its text, an option as wide as its dialog.
  let fillsWidth: Bool

  init(_ element: Element, fillsWidth: Bool = false) {
    self.element = element
    self.fillsWidth = fillsWidth
  }

  var body: some View {
    if element.isShown {
      Button(action: { element.activate() }) {
        Text(element.visibleText)
          .typeset(.label)
          .multilineTextAlignment(.leading)
          .fixedSize(horizontal: false, vertical: true)
          .padding(.horizontal, CGFloat(Metrics.padding))
          .padding(.vertical, CGFloat(Metrics.smallPadding))
          .frame(maxWidth: fillsWidth ? .infinity : nil, alignment: .leading)
      }
      .buttonStyle(ControlStyle(look: element.isSelected == true ? .sun : .plain, isEnabled: element.isEnabled))
      .disabled(!element.isEnabled)
      .described(by: element)
    }
  }
}
