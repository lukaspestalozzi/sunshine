// What every dialog but the notices is made of: its content and, below it, the buttons that end it.
import SunshinePresentation
import SwiftUI

extension EnvironmentValues {
  /// The dialog is higher than its room: its content scrolls, and its buttons stay in view. The sheet host
  /// says so.
  @Entry var dialogScrolls = false
}

struct DialogBody<Content: View, Buttons: View>: View {
  let root: Element
  @ViewBuilder let content: () -> Content
  @ViewBuilder let buttons: () -> Buttons
  @Environment(\.dialogScrolls) private var scrolls

  var body: some View {
    ElementGroup(root) {
      VStack(alignment: .leading, spacing: gap) {
        if scrolls {
          ScrollView { parts }
            // The least height with which the content is of use; it takes all that there is.
            .frame(minHeight: 0, idealHeight: 160, maxHeight: .infinity)
        } else {
          parts
        }
        buttons()
          .frame(maxWidth: .infinity, alignment: .trailing)
      }
      .padding(CGFloat(Metrics.padding))
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }

  private var parts: some View {
    VStack(alignment: .leading, spacing: gap) { content() }
      .frame(maxWidth: .infinity, alignment: .leading)
  }

  private var gap: CGFloat { CGFloat(Metrics.gap) }
}
