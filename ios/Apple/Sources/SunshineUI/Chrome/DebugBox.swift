// The debug box (CFG-4). Skeleton: package 30 writes it.
import SunshinePresentation
import SwiftUI

struct DebugBoxView: View {
  let model: DebugBoxModel

  var body: some View {
    ElementView(model.box)
  }
}
