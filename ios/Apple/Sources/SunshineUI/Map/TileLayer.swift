// The map tiles: one sublayer each, moved and not drawn again (VIEW-6, BUDGET-3). Skeleton: package 22 writes it.
import QuartzCore
import SunshinePresentation

final class TileLayer: CALayer {
  @MainActor func show(_ tiles: [SceneTile]) {}
}
