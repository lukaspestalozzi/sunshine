// The page `Custom resolution` (OVL-9).
import SunshinePresentation
import SwiftUI

struct CustomResolutionPage: View {
  let model: CustomResolutionPageModel

  var body: some View {
    ElementPage(model.root) {
      SettingsList(back: model.back, title: model.title) {
        SliderRow(model.cell, value: model.cellValue)
        SliderRow(model.step, value: model.stepValue)
      }
    }
  }
}
