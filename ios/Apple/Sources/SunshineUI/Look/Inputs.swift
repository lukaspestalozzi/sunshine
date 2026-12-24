// The primitives that take text and a value (design D4.7): the system's own field and slider in the
// app's colours.
import SunshinePresentation
import SwiftUI

/// A text field that follows its element's focus and tells it of the platform's. Its key is Search,
/// and nothing corrects or capitalises what is typed (decision I14).
struct ElementField: View {
  @Bindable var element: FieldElement
  @FocusState private var isFocused: Bool

  init(_ element: FieldElement) {
    self.element = element
  }

  var body: some View {
    if element.isShown {
      TextField(
        "", text: $element.typed, prompt: Text(element.placeholder).foregroundStyle(Color(Palette.faint))
      )
      .typeset(.body)
      .drawn(in: .plain)
      .tint(Color(Palette.ink))
      .autocorrectionDisabled()
      .textInputAutocapitalization(.never)
      .submitLabel(.search)
      .focused($isFocused)
      .onSubmit { element.onSubmit?() }
      .onAppear { isFocused = element.isFocused }
      .onChange(of: element.isFocused) { _, focused in isFocused = focused }
      .onChange(of: isFocused) { _, focused in element.onFocus?(focused) }
      .frame(minHeight: CGFloat(Metrics.touchTarget))
      .accessibilityLabel(element.name ?? element.placeholder)
      .accessibilityIdentifier(element.id.raw)
    }
  }
}

/// A slider with fixed stops; it says the text of its stop.
struct ElementSlider: View {
  let element: SliderElement

  init(_ element: SliderElement) {
    self.element = element
  }

  var body: some View {
    if element.isShown, element.stops.count > 1 {
      Slider(
        value: place, in: 0...Double(element.stops.count - 1), step: 1,
        onEditingChanged: { isMoving in
          if !isMoving { element.onMove?(element.index, true) }
        }
      )
      .tint(Color(Palette.ink))
      .disabled(!element.isEnabled)
      .frame(minHeight: CGFloat(Metrics.touchTarget))
      .accessibilityLabel(element.accessibleName)
      .accessibilityValue(element.stops.indices.contains(element.index) ? element.stops[element.index] : "")
      .accessibilityIdentifier(element.id.raw)
    }
  }

  private var place: Binding<Double> {
    Binding(
      get: { Double(element.index) },
      set: { value in
        let stop = Int(value.rounded())
        if stop != element.index { element.onMove?(stop, false) }
      })
  }
}
