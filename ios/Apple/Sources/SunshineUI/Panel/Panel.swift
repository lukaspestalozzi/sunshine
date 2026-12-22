// The information panel (INFO-3), the same in both layouts: the row of the chips stays in place, and
// what is below it scrolls when the panel gets less height than it takes.
import SunshinePresentation
import SwiftUI

struct PanelView: View {
  let model: PanelModel
  @Environment(\.panelInset) private var inset

  var body: some View {
    VStack(alignment: .leading, spacing: CGFloat(Metrics.gap)) {
      ChipsView(model: model.chips)
      ViewThatFits(in: .vertical) {
        rest
        ScrollView(.vertical) { rest }
      }
    }
    .padding(12)
    .padding(.bottom, inset)
    .frame(maxWidth: .infinity, alignment: .leading)
    .floating()
    .described(by: model.panel)
  }

  private var rest: some View {
    VStack(alignment: .leading, spacing: CGFloat(Metrics.gap)) {
      // The badge stands before the headline, or above it where a line has no room for both.
      ViewThatFits(in: .horizontal) {
        HStack(alignment: .center, spacing: CGFloat(Metrics.gap)) {
          BadgeView(model: model.badge)
          HeadlineView(model: model.headline)
        }
        VStack(alignment: .leading, spacing: CGFloat(Metrics.lineGap)) {
          BadgeView(model: model.badge)
          HeadlineView(model: model.headline)
        }
      }
      TapeRepresentable(model: model.tape)
      HStack(spacing: CGFloat(Metrics.gap)) {
        DetailsToggle(model: model.details)
        Spacer(minLength: 0)
        StripFooter(model: model.strip)
      }
      DetailsView(model: model.details)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}
