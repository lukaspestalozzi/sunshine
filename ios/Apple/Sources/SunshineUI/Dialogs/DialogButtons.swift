// The two buttons that end a dialog: side by side at its right, or one below the other where the texts have
// no room beside each other, so that no word breaks (LOOK-5).
import SunshinePresentation
import SwiftUI

struct DialogButtons: View {
  let cancel: Element
  let confirm: Element
  let look: ButtonLook

  var body: some View {
    ViewThatFits(in: .horizontal) {
      HStack(spacing: gap) { buttons }
      VStack(alignment: .trailing, spacing: gap) { buttons }
    }
    .frame(maxWidth: .infinity, alignment: .trailing)
  }

  private var gap: CGFloat { CGFloat(Metrics.gap) }

  @ViewBuilder private var buttons: some View {
    ElementButton(cancel, .edged)
    ElementButton(confirm, look)
  }
}
