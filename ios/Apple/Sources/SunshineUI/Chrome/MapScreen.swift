// The map screen: the map under the floating elements and the panel (VIEW-1, VIEW-10). Skeleton:
// package 26 places them by `chromeLayout`.
import SunshinePresentation
import SwiftUI

struct MapScreenView: View {
  let model: MapScreenModel
  @Environment(\.windowInsets) private var insets

  var body: some View {
    ElementPage(model.root, isEdgeToEdge: true) {
      ZStack {
        MapRepresentable(scene: model.scene)
        ScrollView {
          VStack(alignment: .leading, spacing: 8) {
            ForEach(Array(model.scene.elements.enumerated()), id: \.offset) { child in
              if child.element.id != model.scene.map.id { ElementView(child.element) }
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
