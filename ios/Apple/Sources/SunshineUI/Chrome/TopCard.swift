// The first-run hint or the attribution card (VIEW-12, VIEW-13). Skeleton: package 26 writes it.
import SunshinePresentation
import SwiftUI

struct TopCardView: View {
  let model: TopCardModel

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      ElementView(model.hint)
      AttributionCard(model: model.attribution)
    }
  }
}
