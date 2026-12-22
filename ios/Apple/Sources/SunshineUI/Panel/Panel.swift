// The information panel (INFO-3). Skeleton: package 24 writes it.
import SunshinePresentation
import SwiftUI

struct PanelView: View {
  let model: PanelModel

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      ChipsView(model: model.chips)
      BadgeView(model: model.badge)
      HeadlineView(model: model.headline)
      ElementView(model.tape.tape)
      TapeRepresentable(model: model.tape)
        .frame(height: 56)
      DetailsView(model: model.details)
      StripFooter(model: model.strip)
    }
    .described(by: model.panel)
  }
}
