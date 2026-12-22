// The overlay: one image with crisp cell edges (OVL-5). A picture has a pixel per cell and is enlarged
// without smoothing; the pattern of unknown lies in the same layer, cut to the unknown cells, and the
// layer's opacity holds for both together. Moving the map moves and scales the layer and draws nothing.
import SunshinePresentation
import UIKit

final class OverlayLayer: CALayer {
  private var shade: CALayer?
  private var pattern: PatternLayer?
  /// The version of the image that is drawn; nil: none.
  private var drawn: Int?

  /// `scale`: the display's pixels per pt.
  @MainActor func show(_ overlay: OverlayLayerModel, scale: Double) {
    guard let image = overlay.image else {
      isHidden = true
      removeParts()
      return
    }
    let size = overlay.size
    let area = CGRect(x: 0, y: 0, width: size.width, height: size.height)
    bounds = area
    if drawn != image.version {
      removeParts()
      draw(OverlayPicture(image.cells), overlay.hatching, area, scale)
      drawn = image.version
    }
    let frame = overlay.frame
    position = CGPoint(x: frame.x + frame.width / 2, y: frame.y + frame.height / 2)
    transform = CATransform3DMakeScale(
      CGFloat(frame.width / max(size.width, 1)), CGFloat(frame.height / max(size.height, 1)), 1)
    opacity = Float(overlay.opacity)
    isHidden = false
  }

  /// The images of cells that can be seen, in pt of the map's layer: one, or two while they blend.
  @MainActor func drawn(in map: CALayer) -> [DrawnOverlay] {
    guard !isHidden, opacity > 0 else { return [] }
    var drawn: [DrawnOverlay] = []
    let parts = sublayers ?? []
    // The pattern is cut by an image of cells too.
    let masks = parts.compactMap { $0.mask }
    for image in parts where !(image is PatternLayer) && image.contents != nil && !image.isHidden && image.opacity > 0 {
      let place = map.convert(image.bounds, from: image)
      let isHard = ([image] + masks).allSatisfy {
        $0.magnificationFilter == .nearest && $0.minificationFilter == .nearest
      }
      drawn.append(
        DrawnOverlay(
          x: Double(place.minX), y: Double(place.minY), width: Double(place.width), height: Double(place.height),
          opacity: Double(opacity * image.opacity), hardEdges: isHard))
    }
    return drawn
  }

  private func removeParts() {
    shade?.removeFromSuperlayer()
    pattern?.removeFromSuperlayer()
    shade = nil
    pattern = nil
    drawn = nil
  }

  private func draw(_ picture: OverlayPicture, _ hatching: Hatching, _ area: CGRect, _ scale: Double) {
    // Both parts are drawn first and then tinted once.
    allowsGroupOpacity = true
    let shade = cells(picture.shade, of: picture, area)
    addSublayer(shade)
    self.shade = shade
    guard let unknown = picture.unknown else { return }
    let pattern = PatternLayer()
    pattern.hatching = hatching
    pattern.contentsScale = CGFloat(scale)
    pattern.frame = area
    pattern.mask = cells(unknown, of: picture, area)
    addSublayer(pattern)
    pattern.setNeedsDisplay()
    self.pattern = pattern
  }

  private func cells(_ pixels: [UInt8], of picture: OverlayPicture, _ area: CGRect) -> CALayer {
    let layer = CALayer()
    layer.frame = area
    layer.magnificationFilter = .nearest
    layer.minificationFilter = .nearest
    layer.contents = image(pixels, of: picture)
    return layer
  }

  private func image(_ pixels: [UInt8], of picture: OverlayPicture) -> CGImage? {
    guard let provider = CGDataProvider(data: Data(pixels) as CFData),
      let space = CGColorSpace(name: CGColorSpace.sRGB)
    else { return nil }
    return CGImage(
      width: picture.width, height: picture.height, bitsPerComponent: 8, bitsPerPixel: 32,
      bytesPerRow: 4 * picture.width, space: space,
      bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue), provider: provider,
      decode: nil, shouldInterpolate: false, intent: .defaultIntent)
  }
}

/// The pattern of unknown over the whole overlay (LOOK-3).
private final class PatternLayer: CALayer {
  var hatching = Hatching()

  override func draw(in context: CGContext) { hatching.draw(in: context, bounds) }
}
