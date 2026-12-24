// The page host (VIEW-1, VIEW-2, decision I2): draws the pages where `PagesModel` says, and gives it
// the fingers of the swipe from the left edge. Everything that decides is in the model.
import SunshinePresentation
import SwiftUI
import UIKit
import UIKit.UIGestureRecognizerSubclass

struct PageHost<PageView: View>: View {
  let pages: PagesModel
  /// The window's width in pt.
  let width: Double
  let page: (Page) -> PageView

  init(_ pages: PagesModel, width: Double, @ViewBuilder page: @escaping (Page) -> PageView) {
    self.pages = pages
    self.width = width
    self.page = page
  }

  var body: some View {
    ZStack {
      EdgeSwipeView(pages: pages)
        .accessibilityHidden(true)
      ForEach(pages.layers) { layer in
        page(layer.page)
          .offset(x: CGFloat(layer.offset * width))
          .allowsHitTesting(layer.isCurrent)
          .accessibilityHidden(!layer.isCurrent)
      }
    }
  }
}

/// Puts the recogniser on the window, for as long as the page host is in it: there it sees every
/// finger and takes none from the page before the swipe has begun.
private struct EdgeSwipeView: UIViewRepresentable {
  let pages: PagesModel

  func makeUIView(context: Context) -> EdgeSwipeHost { EdgeSwipeHost(pages: pages) }
  func updateUIView(_ view: EdgeSwipeHost, context: Context) {}
}

private final class EdgeSwipeHost: UIView {
  private let recogniser: EdgeSwipeRecogniser

  init(pages: PagesModel) {
    recogniser = EdgeSwipeRecogniser(pages: pages)
    super.init(frame: .zero)
    isUserInteractionEnabled = false
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { return nil }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    recogniser.view?.removeGestureRecognizer(recogniser)
    window?.addGestureRecognizer(recogniser)
  }
}

/// Forwards its touches to the model, which recognises the swipe on the app's clock (D5.5). Its states
/// only tell UIKit whom the finger belongs to.
private final class EdgeSwipeRecogniser: UIGestureRecognizer {
  private let pages: PagesModel

  init(pages: PagesModel) {
    self.pages = pages
    super.init(target: nil, action: nil)
    delaysTouchesEnded = false
  }

  // A row or a button under the edge holds its finger from the first moment and would keep it: it waits
  // until the swipe has failed, which a touch that does not begin at the edge does at once.
  override func shouldBeRequiredToFail(by other: UIGestureRecognizer) -> Bool { true }
  override func canBePrevented(by other: UIGestureRecognizer) -> Bool { false }

  override func reset() {
    super.reset()
    pages.fingerLeft()
  }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) { forward(touches, .began) }
  override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent) { forward(touches, .moved) }
  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) { forward(touches, .ended) }
  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) { forward(touches, .cancelled) }

  private func forward(_ touches: Set<UITouch>, _ phase: SunshinePresentation.TouchPhase) {
    guard let view else { return }
    let hadFinger = state == .began || state == .changed
    let hasFinger = pages.touches(
      touches.map { touch in
        let point = touch.location(in: view)
        return pages.sample(
          id: ObjectIdentifier(touch).hashValue, phase: phase, x: Double(point.x), y: Double(point.y),
          realMs: touch.timestamp * 1000)
      }, widthPt: Double(view.bounds.width))
    if hasFinger {
      state = hadFinger ? .changed : .began
    } else if hadFinger {
      state = phase == .ended ? .ended : .cancelled
    } else if !pages.isWatching {
      state = .failed
    }
  }
}
