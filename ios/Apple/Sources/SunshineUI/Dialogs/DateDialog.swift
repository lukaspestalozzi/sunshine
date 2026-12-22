// The date dialog over the system's calendar (INFO-4). Skeleton: package 24 writes it.
import SunshinePresentation
import SwiftUI

struct DateDialog: View {
  let model: DatePickerModel

  var body: some View {
    ElementView(model.root)
  }
}
