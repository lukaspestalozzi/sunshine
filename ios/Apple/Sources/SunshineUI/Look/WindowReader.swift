// The window's size and what the system's bars and controls take from it: the only place that reads
// them (VIEW-4, VIEW-11). SwiftUI says the size and the insets, the keyboard's too, and says them again
// at every rotation and every new size of an iPad window; the controls of such a window, which lie in
// its corner and in no safe area, only UIKit says.
import SunshinePresentation
import SwiftUI
import UIKit

struct WindowReader<Content: View>: View {
  let screen: ScreenModel
  let content: () -> Content
  /// Nothing that is drawn: the two sources put together.
  @State private var readings: WindowReadings

  init(screen: ScreenModel, @ViewBuilder content: @escaping () -> Content) {
    self.screen = screen
    self.content = content
    _readings = State(initialValue: WindowReadings())
  }

  var body: some View {
    GeometryReader { proxy in
      content()
        .background {
          CornerReader(readings: readings, screen: screen)
            .ignoresSafeArea()
            .allowsHitTesting(false)
            .accessibilityHidden(true)
        }
        .onAppear { report(proxy.size, proxy.safeAreaInsets) }
        .onChange(of: proxy.size) { _, size in report(size, proxy.safeAreaInsets) }
        .onChange(of: proxy.safeAreaInsets) { _, insets in report(proxy.size, insets) }
    }
  }

  /// `size` is the part inside the insets.
  private func report(_ size: CGSize, _ insets: EdgeInsets) {
    readings.window = LayoutSize(
      width: Double(size.width + insets.leading + insets.trailing),
      height: Double(size.height + insets.top + insets.bottom))
    readings.insets = LayoutInsets(
      top: Double(insets.top), left: Double(insets.leading), bottom: Double(insets.bottom),
      right: Double(insets.trailing))
    readings.tell(screen)
  }
}

@MainActor private final class WindowReadings {
  /// nil until SwiftUI has said it.
  var window: LayoutSize?
  var insets = LayoutInsets()
  /// How far down the controls of an iPad window reach; 0 where there are none.
  var controls = 0.0

  func tell(_ screen: ScreenModel) {
    guard let window else { return }
    screen.windowChanged(
      window,
      insets: LayoutInsets(
        top: max(insets.top, controls), left: insets.left, bottom: insets.bottom, right: insets.right))
  }
}

private struct CornerReader: UIViewRepresentable {
  let readings: WindowReadings
  let screen: ScreenModel

  func makeUIView(context: Context) -> CornerView { CornerView(readings: readings, screen: screen) }
  func updateUIView(_ view: CornerView, context: Context) {}
}

/// Fills the window and draws nothing. A view inside it stands in the safe area without the corner that
/// the window's controls take, so a change of either lays this one out again.
private final class CornerView: UIView {
  private let readings: WindowReadings
  private let screen: ScreenModel
  private let free = UIView()

  init(readings: WindowReadings, screen: ScreenModel) {
    self.readings = readings
    self.screen = screen
    super.init(frame: .zero)
    isUserInteractionEnabled = false
    free.translatesAutoresizingMaskIntoConstraints = false
    addSubview(free)
    let area = layoutGuide(for: .safeArea(cornerAdaptation: .vertical))
    NSLayoutConstraint.activate([
      free.topAnchor.constraint(equalTo: area.topAnchor),
      free.leadingAnchor.constraint(equalTo: area.leadingAnchor),
      free.trailingAnchor.constraint(equalTo: area.trailingAnchor),
      free.bottomAnchor.constraint(equalTo: area.bottomAnchor),
    ])
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { return nil }

  override func layoutSubviews() {
    super.layoutSubviews()
    // Only the iPad's windows have controls.
    guard let window, traitCollection.userInterfaceIdiom == .pad else { return }
    let controls = Double(convert(free.frame, to: window).minY)
    guard controls != readings.controls else { return }
    readings.controls = controls
    readings.tell(screen)
  }
}
