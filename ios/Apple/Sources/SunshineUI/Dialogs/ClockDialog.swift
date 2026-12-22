// The clock dialog over the system's wheels (INFO-4). Skeleton: package 24 writes it.
import SunshinePresentation
import SwiftUI

struct ClockDialog: View {
  let model: ClockPickerModel

  var body: some View {
    ElementView(model.root)
  }
}
