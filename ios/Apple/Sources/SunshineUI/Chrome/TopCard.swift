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
        ElementLinkLine(model.attribution.elevationLine)
        ElementButton(model.gotIt, .sun)
      }
      AttributionCard(model: model.attribution, place: place)
    }
  }
}
