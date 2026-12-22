// The state badge (INFO-7). Skeleton: package 27 writes it.
import SunshinePresentation
import SwiftUI

struct BadgeView: View {
  let model: BadgeModel

  var body: some View {
    ElementView(model.badge)
  }
}
