// The card with the overlay's notice (OVL-2, OVL-6). Skeleton: package 28 writes it.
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
