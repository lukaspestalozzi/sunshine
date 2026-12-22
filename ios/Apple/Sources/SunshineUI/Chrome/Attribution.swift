// The attribution card with the legend (VIEW-13). Skeleton: package 26 writes it.
import SunshinePresentation
import SwiftUI

struct AttributionCard: View {
  let model: AttributionModel

  var body: some View {
    ElementView(model.card)
  }
}
