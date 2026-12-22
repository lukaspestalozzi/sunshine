// What the pages `Settings` and `Custom resolution` are made of beside the primitives of `Look/`.
import SunshinePresentation
import SwiftUI

/// The bar with the back arrow and the title, over a list that scrolls. The bar stays in view.
struct SettingsList<Content: View>: View {
  let back: Element
  let title: Element
  let content: () -> Content

  init(back: Element, title: Element, @ViewBuilder content: @escaping () -> Content) {
    self.back = back
    self.title = title
    self.content = content
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      PageBar(back: back) { ElementText(title, .title) }
      ScrollView {
        // Every row exists from the start: a test finds each of them, and there are few.
        VStack(alignment: .leading, spacing: 0) { content() }
          .frame(maxWidth: .infinity, alignment: .leading)
          .padding(.bottom, CGFloat(Metrics.padding))
      }
    }
  }
}

/// The heading of a section.
struct SectionHeading: View {
  let element: Element

  init(_ element: Element) {
    self.element = element
  }

  var body: some View {
    ElementText(element, .heading)
      .padding(.horizontal, CGFloat(Metrics.padding))
      .padding(.top, CGFloat(2 * Metrics.padding))
      .padding(.bottom, CGFloat(Metrics.smallPadding))
  }
}

/// A line under an entry, or one of About.
struct SettingsLine: View {
  let element: Element
  let tone: Tone

  init(_ element: Element, in tone: Tone = .secondary) {
    self.element = element
    self.tone = tone
  }

  var body: some View {
    ElementText(element, .small, in: tone)
      .padding(.horizontal, CGFloat(Metrics.padding))
      .padding(.vertical, CGFloat(Metrics.smallPadding))
  }
}

/// A button that is no entry with a value.
struct SettingsButton: View {
  let element: Element

  init(_ element: Element) {
    self.element = element
  }

  var body: some View {
    ElementButton(element, .edged)
      .padding(.horizontal, CGFloat(Metrics.padding))
      .padding(.vertical, CGFloat(Metrics.smallPadding))
  }
}

/// A slider under its name and its value.
struct SliderRow: View {
  let slider: SliderElement
  let value: Element

  init(_ slider: SliderElement, value: Element) {
    self.slider = slider
    self.value = value
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack(spacing: CGFloat(Metrics.gap)) {
        Text(slider.accessibleName)
          .typeset(.body)
          .drawn(in: .plain)
          .fixedSize(horizontal: false, vertical: true)
          // The slider says its name itself.
          .accessibilityHidden(true)
        Spacer(minLength: 0)
        ElementText(value, .body, in: .secondary)
      }
      ElementSlider(slider)
    }
    .padding(.horizontal, CGFloat(Metrics.padding))
    .padding(.vertical, CGFloat(Metrics.smallPadding))
  }
}

/// A line of About that is one link: underlined Ink, over the whole width (CFG-3).
struct LinkRow: View {
  let element: Element

  init(_ element: Element) {
    self.element = element
  }

  var body: some View {
    if element.isShown {
      Button(action: { element.activate() }) {
        Text(element.visibleText)
          .underline()
          .typeset(.small)
          .multilineTextAlignment(.leading)
          .fixedSize(horizontal: false, vertical: true)
      }
      .buttonStyle(LinkRowStyle())
      .described(by: element)
      // It is a link and no button.
      .accessibilityRemoveTraits(.isButton)
    }
  }
}

private struct LinkRowStyle: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .drawn(in: .plain)
      .padding(.horizontal, CGFloat(Metrics.padding))
      .padding(.vertical, CGFloat(Metrics.smallPadding))
      .frame(maxWidth: .infinity, minHeight: CGFloat(Metrics.touchTarget), alignment: .leading)
      .background(Color(Palette.paper))
      .opacity(configuration.isPressed ? Metrics.pressed : 1)
  }
}
