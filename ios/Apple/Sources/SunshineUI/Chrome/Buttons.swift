// The search pill (VIEW-10): the crosshair's coordinates, which are never cut off. Where the text has no
// room beside the symbol, it takes the whole pill and wraps.
import SunshinePresentation
import SwiftUI

struct SearchPill: View {
  let model: ButtonsModel

  var body: some View {
    ElementPartsButton(model.pill, .edged) {
      ViewThatFits(in: .horizontal) {
        HStack(spacing: CGFloat(Metrics.symbolGap)) {
          if let symbol = model.pill.symbol { Symbol(symbol) }
          ElementText(model.coordinates, .label)
        }
        ElementText(model.coordinates, .label)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}
