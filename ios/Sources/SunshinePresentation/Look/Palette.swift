// The colours of LOOK-1 as values, each with its one meaning; the views make them SwiftUI's and
// UIKit's (`SunshineUI/Look/Colours.swift`).
import Foundation

/// A colour in sRGB.
public struct Colour: Sendable, Hashable {
  public var red, green, blue: UInt8

  /// `hex`: 0xRRGGBB.
  public init(_ hex: UInt32) {
    red = UInt8(hex >> 16 & 0xFF)
    green = UInt8(hex >> 8 & 0xFF)
    blue = UInt8(hex & 0xFF)
  }

  /// This colour drawn with an opacity over another, rounded per channel.
  public func over(_ ground: Colour, opacity: Double) -> Colour {
    let mix = { (a: UInt8, b: UInt8) in UInt8((Double(a) * opacity + Double(b) * (1 - opacity)).rounded()) }
    var mixed = self
    mixed.red = mix(red, ground.red)
    mixed.green = mix(green, ground.green)
    mixed.blue = mix(blue, ground.blue)
    return mixed
  }

  /// The relative luminance of WCAG 2.
  public var luminance: Double {
    let linear = { (channel: UInt8) -> Double in
      let c = Double(channel) / 255
      return c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4)
    }
    return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue)
  }

  /// The contrast of WCAG 2 between two colours, from 1 to 21 (LOOK-5).
  public func contrast(with other: Colour) -> Double {
    let (a, b) = (luminance, other.luminance)
    return (max(a, b) + 0.05) / (min(a, b) + 0.05)
  }
}

/// LOOK-1's table.
public enum Palette {
  /// Every surface.
  public static let paper = Colour(0xFFFFFF)
  /// Text and icons.
  public static let ink = Colour(0x14202B)
  /// Secondary text.
  public static let slate = Colour(0x4A5866)
  /// Sun; also what is selected and the primary action, always with Ink text or an Ink edge.
  public static let sun = Colour(0xFFC400)
  /// Terrain shade.
  public static let shade = Colour(0x3A6496)
  public static let night = Colour(0x0E1B2C)
  /// No tile, not computed yet, the ground of the unknown hatching.
  public static let fog = Colour(0xE1E6EB)
  /// The stripes of the unknown hatching.
  public static let hatch = Colour(0x66717D)
  /// The fresh position; destructive actions.
  public static let here = Colour(0xD42A20)
  /// An old position.
  public static let stale = Colour(0x8A949E)

  /// Placeholders and the labels of what cannot be used: Ink at 66 % over Paper (LOOK-5 asks 5:1).
  public static let faint = ink.over(paper, opacity: 0.66)
  /// The thin line around a surface that floats over the map: Ink at 24 % over Paper.
  public static let edge = ink.over(paper, opacity: 0.24)
}

/// What a text or an icon is drawn in, by what it is.
public enum Tone: Sendable, Hashable, CaseIterable {
  /// Text and icons.
  case plain
  case secondary
  /// A placeholder, or the label of what cannot be used.
  case faint
  case destructive
  /// On Shade and on Night.
  case onDark

  public var colour: Colour {
    switch self {
    case .plain: Palette.ink
    case .secondary: Palette.slate
    case .faint: Palette.faint
    case .destructive: Palette.here
    case .onDark: Palette.paper
    }
  }
}
