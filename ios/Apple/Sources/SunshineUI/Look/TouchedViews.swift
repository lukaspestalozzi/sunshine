// The two views that read their touches themselves (design D5.5), for the XCTests of this package. These
// run on a Release build as everything else, where a test sees of a module only what is public. The app
// takes the views through `MapRepresentable` and `TapeRepresentable`.
import SunshinePresentation
import UIKit

public enum TouchedViews {
  @MainActor public static func map(_ scene: MapSceneModel) -> UIView { MapView(scene: scene) }

  @MainActor public static func tape(_ model: TapeModel) -> UIView {
    TimeTapeView(model: model, font: UIFont.systemFont(ofSize: 12))
  }
}
