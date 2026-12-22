// The floating elements (VIEW-10). Skeleton: package 26 writes it.
import SunshinePresentation
import SwiftUI

struct ChromeView: View {
  let model: ChromeModel

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      ButtonsView(model: model.buttons)
      OverlayToggleView(model: model.toggle)
      StatusCardView(model: model.status)
      ElementView(model.offline)
      TopCardView(model: model.topCard)
      DebugBoxView(model: model.debug)
      LocationButtonView(model: model.location)
      NoticeView(model: model.notice)
    }
  }
}
