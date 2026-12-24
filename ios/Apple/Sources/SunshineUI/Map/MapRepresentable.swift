// The map in SwiftUI (design D4.7).
import SunshinePresentation
import SwiftUI

struct MapRepresentable: UIViewRepresentable {
  let scene: MapSceneModel

  func makeUIView(context: Context) -> MapView { MapView(scene: scene) }
  /// The view follows its scene by itself.
  func updateUIView(_ view: MapView, context: Context) {}
}
