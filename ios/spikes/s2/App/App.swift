import UIKit

/// S2's screen: the palette of LOOK-1, a line of 1 px, and a map made of layers with an overlay
/// image whose cells have hard edges. Every sample names a pixel and the colour drawn there.
@MainActor func makeRoot() -> UIViewController {
  let screen = PixelController()
  AppLink.shared.start { command, message, reply in
    switch command {
    case "samples":
      reply(["samples": screen.samples, "scale": Double(screen.scale)])
    case "read":
      reply(screen.read(message["method"] as? String ?? "", whole: message["whole"] as? Bool ?? true))
    default:
      reply(["error": "unknown command \(command)"])
    }
  }
  return screen
}

/// The palette (SPEC LOOK-1).
private let palette: [(String, Int)] = [
  ("Paper", 0xFFFFFF), ("Ink", 0x14202B), ("Slate", 0x4A5866), ("Sun", 0xFFC400), ("Shade", 0x3A6496),
  ("Night", 0x0E1B2C), ("Fog", 0xE1E6EB), ("Hatch", 0x66717D), ("Here", 0xD42A20), ("Stale", 0x8A949E),
]
private let sRGB = CGColorSpace(name: CGColorSpace.sRGB)!

private func parts(_ colour: Int) -> [Int] { [colour >> 16 & 255, colour >> 8 & 255, colour & 255] }

private func color(_ colour: Int, alpha: CGFloat = 1) -> CGColor {
  let part = parts(colour).map { CGFloat($0) / 255 }
  return CGColor(colorSpace: sRGB, components: [part[0], part[1], part[2], alpha])!
}

/// An sRGB image of `side` x `side` px from one RGBA value per pixel.
private func image(side: Int, _ pixel: (_ x: Int, _ y: Int) -> [UInt8]) -> CGImage {
  var bytes: [UInt8] = []
  for y in 0..<side { for x in 0..<side { bytes += pixel(x, y) } }
  return CGImage(
    width: side, height: side, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: side * 4, space: sRGB,
    bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue),
    provider: CGDataProvider(data: Data(bytes) as CFData)!, decode: nil, shouldInterpolate: false,
    intent: .defaultIntent)!
}

final class PixelController: UIViewController {
  /// `kind` is colour, map, edge or line; blend is reported apart.
  private(set) var samples: [Message] = []
  var scale: CGFloat { view.window?.screen.scale ?? 1 }

  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    if samples.isEmpty { draw() }
  }

  private func draw() {
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    view.backgroundColor = .white
    // The palette: ten squares of 30 pt.
    for (index, entry) in palette.enumerated() {
      let square = UIView(frame: CGRect(x: 20 + index * 36, y: 120, width: 30, height: 30))
      square.backgroundColor = UIColor(cgColor: color(entry.1))
      view.addSubview(square)
      sample(entry.0, "colour", CGPoint(x: 35 + index * 36, y: 135), entry.1)
    }
    // The map: four layers of 128 pt with images, as the app's map tiles will be.
    let map = UIView(frame: CGRect(x: 40, y: 180, width: 256, height: 256))
    map.clipsToBounds = true
    view.addSubview(map)
    let tiles = [0xFFFFFF, 0xA3C586, 0x7BB0D9, 0xF3E2B8]
    for (index, tile) in tiles.enumerated() {
      let part = parts(tile).map { UInt8($0) }
      let layer = CALayer()
      layer.contents = image(side: 256) { _, _ in [part[0], part[1], part[2], 255] }
      layer.frame = CGRect(x: (index % 2) * 128, y: (index / 2) * 128, width: 128, height: 128)
      map.layer.addSublayer(layer)
      // Near the map's own corners, where the overlay has no cell.
      sample("tile \(index)", "map", CGPoint(x: 46 + (index % 2) * 244, y: 186 + (index / 2) * 244), tile)
    }
    // The overlay: 8 x 8 cells of 32 pt; the cells from 2 to 5 are Shade in a checkerboard.
    let overlay = CALayer()
    let shade = parts(0x3A6496).map { UInt8($0) }
    let isShade = { (x: Int, y: Int) in (2..<6).contains(x) && (2..<6).contains(y) && (x + y) % 2 == 0 }
    overlay.contents = image(side: 8) { x, y in isShade(x, y) ? [shade[0], shade[1], shade[2], 255] : [0, 0, 0, 0] }
    overlay.magnificationFilter = .nearest
    overlay.frame = CGRect(x: 0, y: 0, width: 256, height: 256)
    map.layer.addSublayer(overlay)
    // The two pixels on either side of the left edge of the cells (2, 2) and (4, 4).
    for cell in [2, 4] {
      let edge = CGPoint(x: 40 + cell * 32, y: 180 + cell * 32 + 16)
      // The cell to the left is clear: tile 0 beside (2, 2), tile 2 beside (4, 4).
      let left = cell == 2 ? tiles[0] : tiles[2]
      sample("edge \(cell), in", "edge", edge, 0x3A6496)
      sample("edge \(cell), out", "edge", CGPoint(x: edge.x - 1 / scale, y: edge.y), left)
    }
    // A line of 1 px on white, with its neighbours.
    let line = CALayer()
    line.backgroundColor = color(0xD42A20)
    line.frame = CGRect(x: 40, y: 460, width: 200, height: 1 / scale)
    view.layer.addSublayer(line)
    sample("line", "line", CGPoint(x: 100, y: 460), 0xD42A20)
    sample("above the line", "line", CGPoint(x: 100, y: 460 - 1 / scale), 0xFFFFFF)
    sample("below the line", "line", CGPoint(x: 100, y: 460 + 1 / scale), 0xFFFFFF)
    // Shade at 60 % over white, as the overlay blends.
    let blend = CALayer()
    blend.backgroundColor = color(0x3A6496)
    blend.opacity = 0.6
    blend.frame = CGRect(x: 40, y: 480, width: 30, height: 30)
    view.layer.addSublayer(blend)
    let mixed = parts(0x3A6496).map { Int((0.6 * Double($0) + 0.4 * 255).rounded()) }
    sample("shade at 60 %", "blend", CGPoint(x: 55, y: 495), mixed[0] << 16 | mixed[1] << 8 | mixed[2])
    CATransaction.commit()
  }

  /// `point` in pt names the pixel whose top left corner it is, or the one it lies in.
  private func sample(_ name: String, _ kind: String, _ point: CGPoint, _ colour: Int) {
    samples.append([
      "name": name, "kind": kind, "x": Int((point.x * scale).rounded()), "y": Int((point.y * scale).rounded()),
      "rgb": parts(colour),
    ])
  }

  /// Draws the window into sRGB pixels of 8 bit and answers the colours of the samples, and the ms
  /// that the drawing took. A part is the 100 x 100 pt at the map's corner.
  func read(_ method: String, whole: Bool) -> Message {
    guard let window = view.window else { return ["error": "no window"] }
    let area = whole ? window.bounds : CGRect(x: 40, y: 180, width: 100, height: 100)
    let width = Int(area.width * scale)
    let height = Int(area.height * scale)
    let start = Date()
    guard
      let context = CGContext(
        data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width * 4, space: sRGB,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
    else { return ["error": "no context"] }
    var space = "sRGB"
    var drawn = true
    if method == "renderer" {
      let format = UIGraphicsImageRendererFormat()
      format.scale = scale
      format.preferredRange = .standard
      format.opaque = true
      let image = UIGraphicsImageRenderer(bounds: area, format: format).image { _ in
        drawn = window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
      }
      guard let picture = image.cgImage else { return ["error": "no image"] }
      space = (picture.colorSpace?.name as String?) ?? "none"
      context.draw(picture, in: CGRect(x: 0, y: 0, width: width, height: height))
    } else {
      // UIKit's directions: the origin at the top left.
      context.translateBy(x: 0, y: CGFloat(height))
      context.scaleBy(x: scale, y: -scale)
      context.translateBy(x: -area.minX, y: -area.minY)
      UIGraphicsPushContext(context)
      if method == "layer" {
        window.layer.render(in: context)
      } else {
        drawn = window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
      }
      UIGraphicsPopContext()
    }
    let ms = Date().timeIntervalSince(start) * 1000
    guard let data = context.data else { return ["error": "no pixels"] }
    let bytes = data.bindMemory(to: UInt8.self, capacity: width * height * 4)
    var colours: [[Int]] = []
    if whole {
      for sample in samples {
        let at = ((sample["y"] as? Int ?? 0) * width + (sample["x"] as? Int ?? 0)) * 4
        colours.append([Int(bytes[at]), Int(bytes[at + 1]), Int(bytes[at + 2])])
      }
    }
    return ["ms_drawn": ms, "colours": colours, "space": space, "drawn": drawn, "size": [width, height]]
  }
}
