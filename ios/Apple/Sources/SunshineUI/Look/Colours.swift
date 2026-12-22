// The palette of LOOK-1 as SwiftUI's and UIKit's colours, in sRGB.
import SunshinePresentation
import SwiftUI
import UIKit

extension Color {
  init(_ colour: Colour) {
    self.init(
      .sRGB, red: Double(colour.red) / 255, green: Double(colour.green) / 255, blue: Double(colour.blue) / 255,
      opacity: 1)
  }
}

extension UIColor {
  convenience init(_ colour: Colour) {
    self.init(
      red: CGFloat(colour.red) / 255, green: CGFloat(colour.green) / 255, blue: CGFloat(colour.blue) / 255, alpha: 1)
  }
}

extension View {
  /// Draws text and symbols in a tone.
  func drawn(in tone: Tone) -> some View { foregroundStyle(Color(tone.colour)) }

  /// A Paper card with a thin edge: every surface that floats over the map.
  func floating(corner: Double = Metrics.corner) -> some View {
    background(Color(Palette.paper))
      .clipShape(RoundedRectangle(cornerRadius: corner))
      .overlay {
        RoundedRectangle(cornerRadius: corner).strokeBorder(Color(Palette.edge), lineWidth: Metrics.edge)
      }
  }
}
