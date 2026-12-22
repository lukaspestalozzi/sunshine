// The location notice (POS-3). Skeleton: package 29 writes it.
import SunshinePresentation
import SwiftUI

struct NoticeView: View {
  let model: NoticeModel

  var body: some View {
    ElementView(model.notice)
  }
}
