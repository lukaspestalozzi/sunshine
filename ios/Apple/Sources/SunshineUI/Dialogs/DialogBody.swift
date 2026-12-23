// What every dialog but the notices is made of: its content and, below it, the buttons that end it. Where
// the window is too low for both, the content scrolls and the buttons stay in view (LOOK-5).
import SunshinePresentation
import SwiftUI

struct DialogBody<Content: View, Buttons: View>: View {
  let root: Element
  @ViewBuilder let content: () -> Content
  @ViewBuilder let buttons: () -> Buttons
  /// How high the content is by itself. It is read whenever it changes: the system's calendar grows with the
  /// text size only once it is on the screen.
  @State private var height: CGFloat = 0

  var body: some View {
    ElementGroup(root) {
      VStack(alignment: .leading, spacing: gap) {
        ScrollView {
          VStack(alignment: .leading, spacing: gap) { content() }
            .frame(maxWidth: .infinity, alignment: .leading)
            .onGeometryChange(for: CGFloat.self) {
              $0.size.height
            } action: {
              height = $0
            }
        }
        .scrollBounceBehavior(.basedOnSize)
        .frame(maxHeight: height)
        buttons()
          .frame(maxWidth: .infinity, alignment: .trailing)
      }
      .padding(CGFloat(Metrics.padding))
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }

  private var gap: CGFloat { CGFloat(Metrics.gap) }
}
