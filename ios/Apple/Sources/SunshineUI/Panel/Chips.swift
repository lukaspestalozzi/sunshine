// The date chip, the time chip and `Now` (INFO-4): one row, and more rows when the texts are too wide
// for one. A text that is wider than its row wraps in its chip (LOOK-5).
import SunshinePresentation
import SwiftUI

struct ChipsView: View {
  let model: ChipsModel

  var body: some View {
    ViewThatFits(in: .horizontal) {
      HStack(spacing: gap) {
        chip(model.date)
        chip(model.time)
        chip(model.now)
      }
      VStack(alignment: .leading, spacing: gap) {
        chip(model.date)
        HStack(spacing: gap) {
          chip(model.time)
          chip(model.now)
        }
      }
      VStack(alignment: .leading, spacing: gap) {
        chip(model.date)
        chip(model.time)
        chip(model.now)
      }
    }
  }

  private var gap: CGFloat { CGFloat(Metrics.gap) }

  private func chip(_ element: Element) -> some View { ElementButton(element, .edged) }
}
