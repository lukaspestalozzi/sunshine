// What the map view and the time tape make of UIKit's touches (VIEW-6, INFO-5, design D5.5, D6.6). The
// scenarios give two fingers and short drags to the app behind these views, so the way through the views is
// shown here. That iOS itself delivers such touches stays unproven.
import SunshineApp
import SunshineCore
import SunshinePlatform
import SunshinePresentation
import SunshineState
import SunshineUI
import UIKit
import XCTest

/// One finger. UIKit keeps one `UITouch` for a finger from its landing until it leaves, and so do these tests.
private final class Finger: UITouch {
  var place = CGPoint.zero
  var seconds = 0.0

  override func location(in view: UIView?) -> CGPoint { place }
  override var timestamp: TimeInterval { seconds }
}

/// The app over the fake platform with its map at Interlaken, and one of its views under the fingers. Reduce
/// Motion is on: a zoom by a tap, or a fling, is at its end at once.
@MainActor private final class Touched {
  let fake = FakePlatform()
  let graph: AppGraph
  let view: UIView
  /// The time of the touches, in s.
  private var seconds = 100.0

  static let width = 402.0
  static let height = 874.0

  init(size: CGSize, _ make: @MainActor (AppGraph) -> UIView) {
    fake.system.change(reduceMotion: true)
    graph = AppGraph(platform: fake.platform)
    graph.screen.windowChanged(LayoutSize(width: Self.width, height: Self.height), insets: LayoutInsets())
    graph.camera.set(Camera(centre: LatLon(lat: 46.6863, lon: 7.8632), zoom: 12), animated: false)
    view = make(graph)
    view.frame = CGRect(origin: .zero, size: size)
    view.layoutIfNeeded()
  }

  static func map() -> Touched {
    Touched(size: CGSize(width: width, height: height)) { TouchedViews.map($0.screen.map.scene) }
  }

  static func tape() -> Touched {
    Touched(size: CGSize(width: 360, height: 60)) { TouchedViews.tape($0.screen.map.panel.tape) }
  }

  func end() {
    graph.shutDown {}
    fake.cleanUp()
  }

  // MARK: Fingers

  func finger(_ x: Double, _ y: Double) -> Finger {
    let finger = Finger()
    finger.place = CGPoint(x: x, y: y)
    return finger
  }

  /// The fingers come down in one event, each on the view itself.
  func land(_ fingers: Finger...) {
    for finger in fingers {
      XCTAssertTrue(view.hitTest(finger.place, with: nil) === view, "another view takes the finger at \(finger.place)")
    }
    view.touchesBegan(event(fingers, after: 0.016), with: nil)
  }

  /// One finger moves on, in an event of its own.
  func move(_ finger: Finger, by x: Double, _ y: Double) {
    move([(finger, x, y)])
  }

  /// Fingers move on in one event.
  func move(_ ways: [(finger: Finger, x: Double, y: Double)]) {
    for way in ways {
      way.finger.place = CGPoint(x: Double(way.finger.place.x) + way.x, y: Double(way.finger.place.y) + way.y)
    }
    view.touchesMoved(event(ways.map { $0.finger }, after: 0.016), with: nil)
  }

  /// The fingers leave in one event, `after` so many s: 0.2 s of rest are no fling.
  func lift(_ fingers: Finger..., after: Double = 0.2) {
    view.touchesEnded(event(fingers, after: after), with: nil)
  }

  func cancel(_ fingers: Finger...) {
    view.touchesCancelled(event(fingers, after: 0.016), with: nil)
  }

  private func event(_ fingers: [Finger], after: Double) -> Set<UITouch> {
    seconds += after
    var touches: Set<UITouch> = []
    for finger in fingers {
      finger.seconds = seconds
      touches.insert(finger)
    }
    return touches
  }

  // MARK: The map

  var camera: Camera { graph.camera.camera }

  /// The position under a point of the view, and where the map draws one now.
  func position(at x: Double, _ y: Double) -> LatLon {
    camera.position(right: x - Self.width / 2, below: y - Self.height / 2)
  }
  func point(of place: LatLon) -> (x: Double, y: Double) {
    let way = camera.offset(of: place)
    return (Self.width / 2 + way.x, Self.height / 2 + way.y)
  }

  /// Whether no layer of the view is turned or tilted, once it has drawn the map as it is now.
  func isNorthUpAndFlat() -> Bool {
    _ = fake.clock.drawFrame()
    view.setNeedsLayout()
    view.layoutIfNeeded()
    var layers: [CALayer] = [view.layer]
    while let layer = layers.popLast() {
      for t in [layer.transform, layer.sublayerTransform] {
        let aside = [t.m12, t.m13, t.m14, t.m21, t.m23, t.m24, t.m31, t.m32, t.m34]
        if aside.contains(where: { $0 != 0 }) { return false }
      }
      layers += layer.sublayers ?? []
    }
    return true
  }
}

final class TouchTests: XCTestCase {
  @MainActor private func expect(
    _ map: Touched, draws place: LatLon, at x: Double, _ y: Double, zoom: Double, line: UInt = #line
  ) {
    let point = map.point(of: place)
    XCTAssertEqual(point.x, x, accuracy: 0.001, line: line)
    XCTAssertEqual(point.y, y, accuracy: 0.001, line: line)
    XCTAssertEqual(map.camera.zoom, zoom, accuracy: 1e-9, line: line)
  }

  // MARK: Two fingers on the map

  @MainActor func testAPinchZoomsAboutTheMiddleOfItsFingers() {
    let map = Touched.map()
    defer { map.end() }
    XCTAssertTrue(map.view.isMultipleTouchEnabled, "UIKit gives the view the first finger alone")
    let middle = map.position(at: 200, 300)
    let (left, right) = (map.finger(150, 300), map.finger(250, 300))
    map.land(left)
    map.land(right)
    for _ in 0..<10 { map.move([(left, -5, 0), (right, 5, 0)]) }
    expect(map, draws: middle, at: 200, 300, zoom: 13)
    for _ in 0..<10 { map.move([(left, 7.5, 0), (right, -7.5, 0)]) }
    expect(map, draws: middle, at: 200, 300, zoom: 11)
    map.lift(left, right)
    expect(map, draws: middle, at: 200, 300, zoom: 11)
  }

  @MainActor func testTwoFingersThatTurnOrGoUpTogetherChangeNothing() {
    let map = Touched.map()
    defer { map.end() }
    let before = map.camera
    let (one, other) = (map.finger(281, 437), map.finger(121, 437))
    map.land(one, other)
    var last = (x: 80.0, y: 0.0)
    for step in 1...20 {
      let angle = Double(step) * .pi / 40
      let next = (x: 80 * cos(angle), y: 80 * sin(angle))
      let way = (x: next.x - last.x, y: next.y - last.y)
      map.move([(one, way.x, way.y), (other, -way.x, -way.y)])
      last = next
    }
    XCTAssertEqual(map.camera, before)
    for _ in 0..<10 { map.move([(one, 0, -10), (other, 0, -10)]) }
    map.lift(one, other)
    XCTAssertEqual(map.camera, before)
    XCTAssertTrue(map.isNorthUpAndFlat())
  }

  @MainActor func testATapWithTwoFingersZoomsOutByOneLevelAboutTheirMiddle() {
    let map = Touched.map()
    defer { map.end() }
    let middle = map.position(at: 200, 300)
    let (left, right) = (map.finger(170, 300), map.finger(230, 300))
    map.land(left, right)
    map.lift(left, right, after: 0.05)
    expect(map, draws: middle, at: 200, 300, zoom: 11)
  }

  /// Each event holds one finger alone, as UIKit sends them when only that one has moved: the view must know
  /// the finger again.
  @MainActor func testAFingerIsTheSameOneFromItsLandingUntilItLeaves() {
    let map = Touched.map()
    defer { map.end() }
    let middle = map.position(at: 201, 437)
    let (left, right) = (map.finger(151, 437), map.finger(251, 437))
    map.land(left)
    map.land(right)
    for _ in 0..<10 { map.move(right, by: 10, 0) }
    // From 100 pt to 200 pt between them, about the point that was between them at first.
    expect(map, draws: middle, at: 201, 437, zoom: 13)
    map.lift(left)
    for _ in 0..<5 { map.move(right, by: -4, 0) }
    expect(map, draws: middle, at: 181, 437, zoom: 13)
    map.lift(right)
    let third = map.finger(201, 437)
    map.land(third)
    for _ in 0..<5 { map.move(third, by: 0, 6) }
    map.lift(third)
    expect(map, draws: middle, at: 181, 467, zoom: 13)
  }

  // MARK: One finger on the map

  @MainActor func testADragOf12PtMovesTheMapBy12Pt() {
    let map = Touched.map()
    defer { map.end() }
    let place = map.position(at: 201, 437)
    let finger = map.finger(201, 437)
    map.land(finger)
    for _ in 0..<3 { map.move(finger, by: 4, 0) }
    expect(map, draws: place, at: 213, 437, zoom: 12)
    map.lift(finger)
    expect(map, draws: place, at: 213, 437, zoom: 12)
  }

  @MainActor func testACancelledTouchLeavesTheMapWhereItIs() {
    let map = Touched.map()
    defer { map.end() }
    let place = map.position(at: 201, 437)
    let finger = map.finger(201, 437)
    map.land(finger)
    for _ in 0..<10 { map.move(finger, by: -10, 0) }
    map.cancel(finger)
    expect(map, draws: place, at: 101, 437, zoom: 12)
    // The same drag with a finger that leaves in motion runs on.
    let next = map.finger(201, 437)
    map.land(next)
    for _ in 0..<10 { map.move(next, by: -10, 0) }
    map.lift(next, after: 0.016)
    XCTAssertLessThan(map.point(of: place).x, 0)
    // Two fingers that are taken away have not tapped.
    let before = map.camera
    let (left, right) = (map.finger(170, 300), map.finger(230, 300))
    map.land(left, right)
    map.cancel(left, right)
    XCTAssertEqual(map.camera, before)
  }

  // MARK: The time tape

  /// 60 pt are an hour, and the tape stops on a step of 5 min.
  @MainActor func testADragOf12PtMovesTheTimeTapeBy12Minutes() {
    let screen = Touched.tape()
    defer { screen.end() }
    let tape = screen.graph.tape
    let start = tape.needle
    let (finger, other) = (screen.finger(180, 20), screen.finger(100, 20))
    screen.land(finger)
    screen.land(other)
    for _ in 0..<3 { screen.move([(finger, -4, 0), (other, 9, 0)]) }
    XCTAssertEqual(tape.needle - start, 12 * 60_000)
    screen.lift(finger)
    XCTAssertEqual(tape.needle - start, 10 * 60_000)
    screen.lift(other)
    XCTAssertEqual(screen.graph.selection.selected - start, 10 * 60_000)
  }

  @MainActor func testACancelledTouchLeavesTheTimeTapeOnTheNearestStep() {
    let screen = Touched.tape()
    defer { screen.end() }
    let tape = screen.graph.tape
    let start = tape.needle
    let finger = screen.finger(180, 20)
    screen.land(finger)
    for _ in 0..<3 { screen.move(finger, by: 6, 0) }
    XCTAssertEqual(tape.needle - start, -18 * 60_000)
    screen.cancel(finger)
    XCTAssertEqual(tape.needle - start, -20 * 60_000)
  }
}
