// The debug box (CFG-4). Skeleton: package 30 writes it.
import SunshinePresentation
import SwiftUI

struct DebugBoxView: View {
  let model: DebugBoxModel
  /// How many lines have room (VIEW-11); nil: all.
  let lines: Int?

  var body: some View {
    ElementGroup(model.box) {
      VStack(alignment: .leading, spacing: 0) {
        ForEach(Array(model.box.rows.prefix(lines ?? model.box.rows.count).enumerated()), id: \.offset) { child in
          ElementText(child.element, .mono)
        }
      }
      // The layout counts with this padding above and below the lines.
      .padding(CGFloat(Metrics.smallPadding))
      .frame(maxWidth: .infinity, alignment: .leading)
      .floating()
    }
  }
}
