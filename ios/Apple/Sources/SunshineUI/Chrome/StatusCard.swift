// The card with the overlay's notice (OVL-2, OVL-6); without a notice there is none (OVL-5).
import SunshinePresentation
import SwiftUI

struct StatusCardView: View {
  let model: StatusCardModel
  let place: ChromePlace

  var body: some View {
    ChromeCard(model.card, at: place) {
      ElementText(model.notice)
    }
  }
}
