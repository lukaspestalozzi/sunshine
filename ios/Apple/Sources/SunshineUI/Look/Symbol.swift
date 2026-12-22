// A Material Symbol from the asset catalogue (LOOK-2), in the tone around it. It grows with the text,
// up to half as large again.
import SunshinePresentation
import SwiftUI

struct Symbol: View {
  /// The name of 10.3, as an element's `symbol` holds it.
  let name: String
  @Environment(\.dynamicTypeSize) private var textSize

  init(_ name: String) {
    self.name = name
  }

  var body: some View {
    let side = min(scaled(Metrics.icon, at: textSize), CGFloat(Metrics.icon * 1.5))
    Image(decorative: name)
      .renderingMode(.template)
      .resizable()
      .frame(width: side, height: side)
  }
}
