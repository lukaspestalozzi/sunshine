// The page `Custom resolution` (OVL-9). What its sliders show takes effect when the page is left (CFG-1),
// whichever way: until then the overlay keeps the resolution that it has.
import Observation
import SunshineState

@MainActor @Observable public final class CustomResolutionPageModel {
  private static let cells = Array(1...8)
  private static let steps = [5, 10, 15, 20, 30]

  public let root: Element
  public let back: Element
  public let title = Element(.customResolutionTitle, .heading, text: "Custom resolution")
  public let cell = SliderElement(.customSunShadeCell, name: "Sun & shade cell", stops: cells.map { "\($0) pt" })
  public let cellValue = Element(.customSunShadeCellValue, .text)
  public let step = SliderElement(.customSunShadeStep, name: "Sun & shade step", stops: steps.map { "\($0) min" })
  public let stepValue = Element(.customSunShadeStepValue, .text)

  @ObservationIgnored private let app: AppState
  @ObservationIgnored private var isOpen = false

  public init(_ app: AppState) {
    self.app = app
    back = app.backButton(.customResolutionBack)
    root = Element(.customResolutionPage, .page)
    root.children = [back, title, cell, cellValue, step, stepValue]
    cell.onMove = { [weak self] stop, _ in self?.show(cell: stop) }
    step.onMove = { [weak self] stop, _ in self?.show(step: stop) }
    app.router.onPage { [weak self] in self?.changed(to: $0) }
    showStored()
  }

  private func changed(to page: Page) {
    if page == .customResolution {
      isOpen = true
      showStored()
    } else if isOpen {
      isOpen = false
      store()
    }
  }

  private func showStored() {
    let custom = app.settings.values.custom
    // The store may hold a size between two stops: the nearest one stands for it.
    show(cell: Self.cells.firstIndex(of: Int(custom.cellPt.rounded())) ?? 0)
    show(step: Self.steps.firstIndex(of: custom.stepMinutes) ?? 0)
  }

  private func show(cell stop: Int) {
    cell.index = stop
    cellValue.text = cell.stops[stop]
  }

  private func show(step stop: Int) {
    step.index = stop
    stepValue.text = step.stops[stop]
  }

  private func store() {
    app.settings.set(.customCellPt, Double(Self.cells[cell.index]))
    app.settings.set(.customStepMinutes, Self.steps[step.index])
  }
}
