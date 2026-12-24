// The debug box (CFG-4): its lines in the Mono cut, as many as have room (VIEW-11). It never scrolls.
import SunshinePresentation
import SwiftUI

struct DebugBoxView: View {
  let model: DebugBoxModel
  /// How many lines have room (VIEW-11); nil: all.
  let lines: Int?

  var body: some View {
    ElementGroup(model.box) {
      VStack(alignment: .leading, spacing: 0) {
        ForEach(Array(model.rows(in: lines).enumerated()), id: \.offset) { child in
          ElementText(child.element, .mono)
        }
      }
      .padding(.horizontal, CGFloat(Metrics.smallPadding))
      // The layout counts with this padding above and below the lines.
      .padding(.vertical, CGFloat(Metrics.debugPadding))
      .frame(maxWidth: .infinity, alignment: .leading)
      .floating()
    }
  }
}
