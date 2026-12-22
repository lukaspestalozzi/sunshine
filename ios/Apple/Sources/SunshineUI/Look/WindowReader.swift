// The window's size and what the system's bars take from it: the only place that reads them (VIEW-4,
// VIEW-11). Skeleton: package 33 completes it.
import SunshinePresentation
import SwiftUI

struct WindowReader<Content: View>: View {
  let screen: ScreenModel
  @ViewBuilder let content: () -> Content

  var body: some View {
    GeometryReader { proxy in
      content()
        .onAppear { report(proxy.size, proxy.safeAreaInsets) }
        .onChange(of: proxy.size) { _, size in report(size, proxy.safeAreaInsets) }
        .onChange(of: proxy.safeAreaInsets) { _, insets in report(proxy.size, insets) }
    }
  }

  /// `size` is the part inside the insets.
  private func report(_ size: CGSize, _ insets: EdgeInsets) {
    screen.windowChanged(
      LayoutSize(
        width: Double(size.width + insets.leading + insets.trailing),
        height: Double(size.height + insets.top + insets.bottom)),
      insets: LayoutInsets(
        top: Double(insets.top), left: Double(insets.leading), bottom: Double(insets.bottom),
        right: Double(insets.trailing)))
  }
}
