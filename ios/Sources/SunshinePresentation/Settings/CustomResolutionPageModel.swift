// The page `Custom resolution` (OVL-9). Stub: package 23 writes the body.
import Observation

@MainActor @Observable public final class CustomResolutionPageModel {
  public let root: Element
  public let back: Element
  public let title = Element(.customResolutionTitle, .heading, text: "Custom resolution")
  public let cell = SliderElement(
    .customSunShadeCell, name: "Sun & shade cell", stops: (1...8).map { "\($0) pt" }, index: 1)
  public let cellValue = Element(.customSunShadeCellValue, .text, text: "2 pt")
  public let step = SliderElement(
    .customSunShadeStep, name: "Sun & shade step", stops: [5, 10, 15, 20, 30].map { "\($0) min" })
  public let stepValue = Element(.customSunShadeStepValue, .text, text: "5 min")

  @ObservationIgnored private let app: AppState

  public init(_ app: AppState) {
    self.app = app
    back = app.backButton(.customResolutionBack)
    root = Element(.customResolutionPage, .page)
    root.children = [back, title, cell, cellValue, step, stepValue]
  }
}
