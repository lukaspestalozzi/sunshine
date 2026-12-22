// The bundled typefaces at the device's text size (LOOK-2, LOOK-5, APPLE-3). The files are registered
// by the key `UIAppFonts` of the app's Info.plist (ios/project.yml).
import SunshinePresentation
import SwiftUI
import UIKit

@MainActor extension TypeStyle {
  /// The font at a text size of the device. The marks `′` and `″` come from their own file.
  func font(at textSize: DynamicTypeSize) -> UIFont {
    UIFont(descriptor: descriptor, size: scaled(size, at: textSize))
  }

  private var descriptor: UIFontDescriptor {
    // Core Text's key for the axes of a variable font (kCTFontVariationAttribute), and the axis `wght`.
    let variation = UIFontDescriptor.AttributeName(rawValue: "NSCTFontVariationAttribute")
    let weightAxis = NSNumber(value: 0x7767_6874)
    let marks = UIFontDescriptor(fontAttributes: [.name: Typeface.marksPostScriptName])
    return UIFontDescriptor(fontAttributes: [
      .name: typeface.postScriptName,
      variation: [weightAxis: NSNumber(value: weight)],
      .cascadeList: [marks],
    ])
  }
}

/// A length that grows with the device's text size, as body text does.
@MainActor func scaled(_ value: Double, at textSize: DynamicTypeSize) -> CGFloat {
  let traits = UITraitCollection(preferredContentSizeCategory: UIContentSizeCategory(textSize))
  return UIFontMetrics(forTextStyle: .body).scaledValue(for: CGFloat(value), compatibleWith: traits)
}

private struct Typeset: ViewModifier {
  let style: TypeStyle
  @Environment(\.dynamicTypeSize) private var textSize

  func body(content: Content) -> some View {
    content.font(Font(style.font(at: textSize) as CTFont))
  }
}

extension View {
  /// Sets the text below in a style of the app.
  func typeset(_ style: TypeStyle) -> some View { modifier(Typeset(style: style)) }
}
