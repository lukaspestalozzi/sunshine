// The top card: the first-run hint or the attribution card, of which the model shows one at most
// (VIEW-12, VIEW-13).
import SunshinePresentation
import SwiftUI

struct TopCardView: View {
  let model: TopCardModel
  let place: ChromePlace

  var body: some View {
    VStack(spacing: 0) {
      ChromeCard(model.hint, at: place) {
        ElementText(model.hintText)
        ElementLinkLine(model.attribution.mapLine)
        // Beside the short line, so that the card stands whole over the crosshair of an iPhone.
        ViewThatFits(in: .horizontal) {
          HStack(spacing: CGFloat(Metrics.gap)) {
            ElementLinkLine(model.attribution.elevationLine)
            Spacer(minLength: 0)
            gotIt
          }
          VStack(alignment: .leading, spacing: CGFloat(Metrics.gap)) {
            ElementLinkLine(model.attribution.elevationLine)
            gotIt
          }
        }
      }
      AttributionCard(model: model.attribution, place: place)
    }
  }

  private var gotIt: some View { ElementButton(model.gotIt, .sun) }
}
