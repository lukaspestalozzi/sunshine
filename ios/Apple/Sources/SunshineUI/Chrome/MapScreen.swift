// The map screen: the map from edge to edge under the floating elements and the panel (VIEW-1, VIEW-6,
// VIEW-10). What lies on the map is the map view's own (`Map/MapView.swift`).
import SunshinePresentation
import SwiftUI

struct MapScreenView: View {
  let model: MapScreenModel

  var body: some View {
    ElementPage(model.root, isEdgeToEdge: true) {
      ZStack(alignment: .topLeading) {
        MapRepresentable(scene: model.scene)
        ChromeView(model: model.chrome, panel: model.panel)
      }
    }
  }
}
