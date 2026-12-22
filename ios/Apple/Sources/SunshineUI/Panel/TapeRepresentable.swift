// The time tape in SwiftUI (design D4.7): as wide as the panel, and as high as its hour labels ask at
// the device's text size.
import SunshinePresentation
import SwiftUI
import UIKit

struct TapeRepresentable: View {
  let model: TapeModel
  @Environment(\.dynamicTypeSize) private var textSize

  var body: some View {
    let font = TypeStyle.tiny.font(at: textSize)
    Tape(model: model, font: font)
      .frame(height: CGFloat(TapeMetrics.height(label: Double(font.lineHeight))))
      .frame(maxWidth: .infinity)
  }
}

private struct Tape: UIViewRepresentable {
  let model: TapeModel
  let font: UIFont

  func makeUIView(context: Context) -> TimeTapeView { TimeTapeView(model: model, font: font) }
  func updateUIView(_ view: TimeTapeView, context: Context) { view.labelFont = font }
}
