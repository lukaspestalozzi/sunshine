// The time tape: draws the strip and forwards its touches (INFO-5, design D4.7, D5.5). Skeleton:
// package 24 writes it; until then an `ElementView` stands for its accessibility.
import SunshinePresentation
import UIKit

final class TimeTapeView: UIView {
  private let model: TapeModel

  init(model: TapeModel) {
    self.model = model
    super.init(frame: .zero)
    isMultipleTouchEnabled = true
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { return nil }

  override func layoutSubviews() {
    super.layoutSubviews()
    model.viewChanged(widthPt: Double(bounds.width))
  }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) { forward(touches, .began) }
  override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) { forward(touches, .moved) }
  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) { forward(touches, .ended) }
  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) { forward(touches, .cancelled) }

  private func forward(_ touches: Set<UITouch>, _ phase: SunshinePresentation.TouchPhase) {
    model.touches(
      touches.map { touch in
        let point = touch.location(in: self)
        return model.sample(
          id: ObjectIdentifier(touch).hashValue, phase: phase, x: Double(point.x), y: Double(point.y),
          realMs: touch.timestamp * 1000)
      })
  }
}
