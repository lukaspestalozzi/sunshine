// The sheet host (decision I2): draws the open dialog as a sheet from the bottom edge or as a card in
// the middle, where `SheetModel` says. A tap outside dismisses it, and on a sheet a swipe down on the
// handle.
import SunshinePresentation
import SwiftUI
import UIKit

struct SheetHost<DialogView: View>: View {
  let screen: ScreenModel
  let dialog: (Dialog) -> DialogView

  init(_ screen: ScreenModel, @ViewBuilder dialog: @escaping (Dialog) -> DialogView) {
    self.screen = screen
    self.dialog = dialog
  }

  var body: some View {
    let sheet = screen.sheet
    if let shown = sheet.dialog {
      let insets = screen.map.chrome.insets
      let place = SheetPlace(window: screen.map.chrome.window, insets: insets)
      ZStack(alignment: place.isCard ? .center : .bottom) {
        Button(action: { screen.dismissDialog() }) {
          Color(Palette.ink)
            .opacity(Metrics.scrim * sheet.share)
        }
        .buttonStyle(PlainStyle())
        .accessibilityHidden(true)
        surface(shown, place, bottom: place.isCard ? 0 : insets.bottom)
          .frame(
            maxWidth: CGFloat(place.maxWidth), maxHeight: CGFloat(place.maxHeight),
            alignment: place.isCard ? .center : .bottom
          )
          .opacity(place.isCard ? sheet.share : 1)
          .offset(y: place.isCard ? 0 : CGFloat(sheet.pulled + (1 - sheet.share) * place.maxHeight))
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .allowsHitTesting(sheet.isOpen)
    }
  }

  private func surface(_ shown: Dialog, _ place: SheetPlace, bottom: Double) -> some View {
    let low = place.isCard ? CGFloat(Metrics.sheetCorner) : 0
    let high = CGFloat(Metrics.sheetCorner)
    return VStack(spacing: 0) {
      if !place.isCard {
        SheetHandle(sheet: screen.sheet)
          .frame(height: CGFloat(SheetHandleView.height))
          .accessibilityHidden(true)
      }
      // A dialog that is higher than the window scrolls: above its buttons, or as a whole where they leave
      // the rest no room (LOOK-5).
      ViewThatFits(in: .vertical) {
        dialog(shown)
        dialog(shown).environment(\.dialogScrolls, true)
        ScrollView { dialog(shown) }
      }
    }
    .padding(.bottom, CGFloat(bottom))
    .frame(maxWidth: .infinity)
    .background(Color(Palette.paper))
    .clipShape(
      UnevenRoundedRectangle(
        topLeadingRadius: high, bottomLeadingRadius: low, bottomTrailingRadius: low, topTrailingRadius: high))
  }
}

/// Shows nothing of its own while a finger holds it down.
private struct PlainStyle: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View { configuration.label }
}

private struct SheetHandle: UIViewRepresentable {
  let sheet: SheetModel

  func makeUIView(context: Context) -> SheetHandleView { SheetHandleView(sheet: sheet) }
  func updateUIView(_ view: SheetHandleView, context: Context) {}
}

/// The strip at the top of a sheet: draws the grabber and forwards its touches as samples (D5.5).
private final class SheetHandleView: UIView {
  static let height = 28.0

  private let sheet: SheetModel
  private let grabber = UIView(frame: CGRect(x: 0, y: 0, width: 36, height: 5))

  init(sheet: SheetModel) {
    self.sheet = sheet
    super.init(frame: .zero)
    backgroundColor = UIColor(Palette.paper)
    grabber.backgroundColor = UIColor(Palette.slate)
    grabber.layer.cornerRadius = 2.5
    grabber.isUserInteractionEnabled = false
    addSubview(grabber)
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { return nil }

  override func layoutSubviews() {
    super.layoutSubviews()
    grabber.center = CGPoint(x: bounds.midX, y: bounds.midY)
  }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) { forward(touches, .began) }
  override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) { forward(touches, .moved) }
  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) { forward(touches, .ended) }
  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) { forward(touches, .cancelled) }

  private func forward(_ touches: Set<UITouch>, _ phase: SunshinePresentation.TouchPhase) {
    guard let window else { return }
    // The strip moves with the finger: its place without the pull gives the sheet's height.
    let top = Double(convert(bounds, to: window).minY) - sheet.pulled
    sheet.touches(
      touches.map { touch in
        let point = touch.location(in: window)
        return sheet.sample(
          id: ObjectIdentifier(touch).hashValue, phase: phase, x: Double(point.x), y: Double(point.y),
          realMs: touch.timestamp * 1000)
      }, height: Double(window.bounds.height) - top)
  }
}
