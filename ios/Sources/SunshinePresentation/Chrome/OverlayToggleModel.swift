// The overlay toggle `Off | Sun & shade` (OVL-1). Stub: package 28 writes the body.
import Observation
import SunshineState

@MainActor @Observable public final class OverlayToggleModel {
  public let group: Element
  public let off = Element(.overlayOptionOff, .option, text: "Off")
  public let sunShade = Element(.overlayOptionSunShade, .option, text: "Sun & shade")

  public init(_ app: AppState) {
    group = Element(.overlayToggle, .choiceGroup, children: [off, sunShade])
    let show = { @MainActor [app, off, sunShade] in
      off.isSelected = app.selection.overlay == .off
      sunShade.isSelected = app.selection.overlay == .sunShade
    }
    show()
    app.selection.onChange(show)
    off.onActivate = { [app] in app.selection.choose(.off) }
    sunShade.onActivate = { [app] in app.selection.choose(.sunShade) }
  }
}
