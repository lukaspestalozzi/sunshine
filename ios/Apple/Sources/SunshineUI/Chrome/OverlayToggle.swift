// The toggle `Off | Sun & shade` (OVL-1): two segments beside each other, or below each other where
// large text leaves no room.
import SunshinePresentation
import SwiftUI

struct OverlayToggleView: View {
  let model: OverlayToggleModel

  var body: some View {
    ElementGroup(model.group) {
      ViewThatFits(in: .horizontal) {
        HStack(spacing: 0) {
          ElementOption(model.off)
          ElementOption(model.sunShade)
        }
        VStack(alignment: .leading, spacing: 0) {
          ElementOption(model.off, fillsWidth: true)
          ElementOption(model.sunShade, fillsWidth: true)
        }
      }
      // The card's own edge runs around the segments, not over the Ink edge of the chosen one, and
      // takes no room from the layout.
      .padding(CGFloat(Metrics.edge))
      .floating()
      .padding(CGFloat(-Metrics.edge))
    }
  }
}
