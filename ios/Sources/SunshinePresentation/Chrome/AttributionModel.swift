// The attribution card with the legend (VIEW-13, SRC-2, OVL-5). Stub: package 26 writes the body.
import Observation

@MainActor @Observable public final class AttributionModel {
  public let card: Element
  /// The two lines of SRC-2: in this card, or in the first-run hint while that one shows.
  public let mapLine: LinkLineElement
  public let elevationLine: LinkLineElement
  public let legend: Element
  /// The swatches are drawn, not written: Shade's colour and the hatching.
  public let shadeSwatch = Element(.legendShadeSwatch, .image)
  public let unknownSwatch = Element(.legendUnknownSwatch, .image)
  /// Whether the button opened the card: it then never hides for lack of room.
  public private(set) var isOpenedByButton = false

  public init(_ app: AppState) {
    mapLine = app.linkLine(.attributionMap, .map)
    elevationLine = app.linkLine(.attributionElevation, .elevation)
    let shade = Element(
      .legendShade, .group, children: [shadeSwatch, Element(.unnamed, .text, text: "Shade")])
    let unknown = Element(
      .legendUnknown, .group, children: [unknownSwatch, Element(.unnamed, .text, text: "Unknown")])
    legend = Element(.overlayLegend, .group, children: [shade, unknown])
    card = Element(.attribution, .group, children: [mapLine, elevationLine, legend])
  }

  /// A tap on the attribution button.
  func toggle() {
    card.isShown.toggle()
    isOpenedByButton = card.isShown
  }
}
