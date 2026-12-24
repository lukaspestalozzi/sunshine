// The map screen: the map, the floating elements and the panel (VIEW-1, VIEW-10).
import Observation

@MainActor @Observable public final class MapScreenModel {
  public let root: Element
  public let scene: MapSceneModel
  public let chrome: ChromeModel
  public let panel: PanelModel

  public init(_ app: AppState) {
    scene = MapSceneModel(app)
    chrome = ChromeModel(app)
    panel = PanelModel(app)
    scene.sunLine.stop(before: chrome)
    root = Element(.mapScreen, .page, children: scene.elements + chrome.elements + [panel.panel])
  }
}
