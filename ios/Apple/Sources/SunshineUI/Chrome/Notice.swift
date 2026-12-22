// The location notice (POS-3): one text and its action, side by side, or one over the other at the
// largest text sizes. It follows a finger to the side; `NoticeModel` says when that takes it away.
import SunshinePresentation
import SwiftUI
import UIKit

struct NoticeView: View {
  let model: NoticeModel
  @Environment(\.dynamicTypeSize) private var textSize

  var body: some View {
    ElementGroup(model.notice) {
      parts
        // As the panel's.
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        // Behind the text, which lets the touches through, and beside the button, which takes its own.
        .background { NoticeSwipe(model: model).accessibilityHidden(true) }
        .floating()
        .offset(x: CGFloat(model.pulled))
    }
  }

  @ViewBuilder private var parts: some View {
    if textSize.isAccessibilitySize {
      VStack(alignment: .leading, spacing: CGFloat(Metrics.gap)) {
        text
        ElementButton(model.action, .edged)
      }
    } else {
      HStack(spacing: CGFloat(Metrics.gap)) {
        text
        Spacer(minLength: 0)
        ElementButton(model.action, .edged)
      }
    }
  }

  private var text: some View {
    let dismiss = model.text.actions.first ?? ""
    return ElementText(model.text, .small)
      .allowsHitTesting(false)
      .accessibilityAction(named: Text(dismiss)) { model.text.onAction?(dismiss) }
  }
}

private struct NoticeSwipe: UIViewRepresentable {
  let model: NoticeModel

  func makeUIView(context: Context) -> NoticeSwipeView { NoticeSwipeView(model: model) }
  func updateUIView(_ view: NoticeSwipeView, context: Context) {}
}

/// The ground of the notice: forwards its touches as samples (D5.5). They count in the window, because
/// the notice moves with the finger.
private final class NoticeSwipeView: UIView {
  private let model: NoticeModel

  init(model: NoticeModel) {
    self.model = model
    super.init(frame: .zero)
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { return nil }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) { forward(touches, .began) }
  override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) { forward(touches, .moved) }
  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) { forward(touches, .ended) }
  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) { forward(touches, .cancelled) }

  private func forward(_ touches: Set<UITouch>, _ phase: SunshinePresentation.TouchPhase) {
    guard let window else { return }
    model.touches(
      touches.map { touch in
        let point = touch.location(in: window)
        return model.sample(
          id: ObjectIdentifier(touch).hashValue, phase: phase, x: Double(point.x), y: Double(point.y),
          realMs: touch.timestamp * 1000)
      }, width: Double(bounds.width))
  }
}
