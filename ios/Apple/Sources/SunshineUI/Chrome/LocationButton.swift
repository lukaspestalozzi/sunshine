// The location button (POS-1): its symbol, which pulses while it waits for a position (LOOK-4).
import SunshinePresentation
import SwiftUI

struct LocationButtonView: View {
  let model: LocationButtonModel

  var body: some View {
    ElementButton(model.button, .edged, symbolOpacity: model.iconOpacity)
  }
}
