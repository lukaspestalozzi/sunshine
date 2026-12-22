// The time tape in SwiftUI (design D4.7).
import SunshinePresentation
import SwiftUI

struct TapeRepresentable: UIViewRepresentable {
  let model: TapeModel

  func makeUIView(context: Context) -> TimeTapeView { TimeTapeView(model: model) }
  func updateUIView(_ view: TimeTapeView, context: Context) {}
}
