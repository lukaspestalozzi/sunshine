// The toggle `Off | Sun & shade` (OVL-1). Skeleton: package 28 writes it.
import SunshinePresentation
import SwiftUI

struct OverlayToggleView: View {
  let model: OverlayToggleModel

  var body: some View {
    ElementView(model.group)
  }
}
