// The headline with the day's sun periods (INFO-8). Skeleton: package 27 writes it.
import SunshinePresentation
import SwiftUI

struct HeadlineView: View {
  let model: HeadlineModel

  var body: some View {
    ElementView(model.headline)
  }
}
