// The state badge (INFO-7): its state's text on its state's colour, always as wide as the widest text.
import SunshinePresentation
import SwiftUI

struct BadgeView: View {
  let model: BadgeModel

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: CGFloat(Metrics.smallPadding))
    ZStack {
      ForEach(BadgeModel.texts, id: \.self) { text in
        label(text)
          .opacity(0)
          .accessibilityHidden(true)
      }
      label(model.badge.text)
        .drawn(in: model.tone)
        // On the hatching the text keeps a ground of its own.
        .background(Color(model.ground ?? Palette.fog))
    }
    .padding(.horizontal, CGFloat(Metrics.smallPadding))
    .padding(.vertical, CGFloat(Metrics.lineGap))
    .background { ground }
    .clipShape(shape)
    .overlay { shape.strokeBorder(Color(edge), lineWidth: CGFloat(Metrics.sunEdge)) }
    .described(by: model.badge)
  }

  private func label(_ text: String) -> some View {
    Text(text)
      .typeset(.label)
      .fixedSize()
  }

  @ViewBuilder private var ground: some View {
    if let colour = model.ground {
      Color(colour)
    } else {
      HatchingView()
    }
  }

  /// What is Sun has an Ink edge (LOOK-1); the light grounds have one too, to stand out from the panel.
  private var edge: Colour { model.tone == .onDark ? model.ground ?? Palette.ink : Palette.ink }
}
