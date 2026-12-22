// The map screen: the map under the floating elements and the panel (VIEW-1, VIEW-10). Skeleton:
// package 26 places them by `chromeLayout`.
import SunshinePresentation
import SwiftUI

struct MapScreenView: View {
  let model: MapScreenModel
  @Environment(\.windowInsets) private var insets

  /// The map view has these elements itself (package 22); 27 to 29 add theirs.
  private var drawnByMap: [TestID] { [model.scene.map.id, model.scene.crosshair.element.id] }

  var body: some View {
    ElementPage(model.root, isEdgeToEdge: true) {
      ZStack {
        MapRepresentable(scene: model.scene)
        ScrollView {
          VStack(alignment: .leading, spacing: 8) {
            ForEach(Array(model.scene.elements.enumerated()), id: \.offset) { child in
              if !drawnByMap.contains(child.element.id) { ElementView(child.element) }
            }
            ChromeView(model: model.chrome)
            PanelView(model: model.panel)
          }
          .padding(insets)
        }
      }
    }
  }
}
