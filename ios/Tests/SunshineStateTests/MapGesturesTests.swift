import SunshineCore
import SunshinePlatform
import Testing

@testable import SunshineState

/// What fingers do on the map (VIEW-6, overview decisions 6, 7 and A12).
@MainActor
struct MapGesturesTests {
  private let fake = FakePlatform()
  private let camera: CameraState
  private let gestures: MapGestures
  private let start = Camera(centre: LatLon(lat: 46.6863, lon: 7.8632), zoom: 12)

  init() {
    camera = CameraState(platform: fake.platform)
    gestures = MapGestures(platform: fake.platform, camera: camera)
    camera.set(start, animated: false)
    camera.viewChanged(widthPt: 400, heightPt: 800)
  }

  /// One event: each finger's id with its place from the view's centre.
  private func event(_ phase: TouchPhase, _ ms: Double, _ fingers: [(id: Int, x: Double, y: Double)]) {
    gestures.touches(
      fingers.map {
        TouchSample(id: $0.id, phase: phase, x: 200 + $0.x, y: 400 + $0.y, at: fake.clock.now, realMs: ms)
      })
  }

  private func tap(_ x: Double, _ y: Double, at ms: Double = 0, holding: Double = 50, id: Int = 1) {
    event(.began, ms, [(id, x, y)])
    event(.ended, ms + holding, [(id, x, y)])
  }

  /// A drag at 1000 pt/s that rests before the finger leaves, unless it flings.
  private func drag(_ x: Double, _ y: Double, rest: Double = 200, by phase: TouchPhase = .ended) {
    event(.began, 0, [(1, 0, 0)])
    for i in 1...10 { event(.moved, Double(i) * 10, [(1, x * Double(i) / 10, y * Double(i) / 10)]) }
    event(phase, 100 + rest, [(1, x, y)])
  }

  private func pinch(from: Double, to: Double, y: Double = 0) {
    event(.began, 0, [(1, -from / 2, y), (2, from / 2, y)])
    for i in 1...20 {
      let half = (from + (to - from) * Double(i) / 20) / 2
      event(.moved, Double(i) * 16, [(1, -half, y), (2, half, y)])
    }
    event(.ended, 400, [(1, -to / 2, y), (2, to / 2, y)])
  }

  private func expectCentre(_ lat: Double, _ lon: Double, zoom: Double = 12) {
    #expect(abs(camera.camera.centre.lat - lat) < 0.00001, "\(camera.camera.centre)")
    #expect(abs(camera.camera.centre.lon - lon) < 0.00001, "\(camera.camera.centre)")
    #expect(abs(camera.camera.zoom - zoom) < 1e-9)
  }

  @Test func aDragMovesTheMapWithTheFingerFromItsFirstPt() {
    drag(-100, 0)
    expectCentre(46.6863, 7.880366)
    fake.advance(1000)
    expectCentre(46.6863, 7.880366)
  }

  @Test func aDragUpwards() {
    drag(0, -100)
    expectCentre(46.674523, 7.8632)
  }

  @Test func aFingerWithinTheSlopMovesNothing() {
    event(.began, 0, [(1, 0, 0)])
    event(.moved, 20, [(1, 5, 5)])
    #expect(camera.camera == start)
    event(.moved, 40, [(1, 10, 0)])
    #expect(abs(camera.camera.offset(of: start.centre).x - 10) < 1e-6)
  }

  @Test func aFlingRunsOnAndStopsByItself() {
    drag(-100, 0, rest: 0)
    let released = camera.camera
    // 1000 pt/s for 0.5 s with an even slowing down of the third power: a third of the way of the speed.
    #expect(abs(camera.destination.offset(of: released.centre).x + 1000 * 0.5 / 3) < 1)
    fake.advance(499)
    #expect(camera.isInMotion)
    fake.advance(1)
    #expect(!camera.isInMotion && camera.camera != released)
    fake.advance(200)
    #expect(camera.isAtRest)
  }

  @Test func aFingerEndsAFling() {
    drag(-100, 0, rest: 0)
    fake.advance(100)
    event(.began, 1000, [(2, 0, 0)])
    let held = camera.camera
    fake.advance(1000)
    #expect(camera.camera == held)
  }

  @Test func aDragThatThePlatformTakesAwayFlingsNowhere() {
    drag(-100, 0, rest: 0, by: .cancelled)
    expectCentre(46.6863, 7.880366)
    #expect(!camera.isInMotion)
  }

  @Test func doesNotLeaveTheMapAtThePole() {
    camera.set(Camera(centre: LatLon(lat: 85.04, lon: 10), zoom: 12), animated: false)
    for _ in 1...3 { drag(0, 300) }
    #expect(camera.camera.centre.lat == Earth.latitudeLimit)
  }

  @Test func aPinchZoomsByItsScale() {
    pinch(from: 80, to: 160)
    expectCentre(46.6863, 7.8632, zoom: 13)
    pinch(from: 320, to: 80)
    expectCentre(46.6863, 7.8632, zoom: 11)
    pinch(from: 40, to: 4000)
    expectCentre(46.6863, 7.8632, zoom: 17)
    pinch(from: 9000, to: 1)
    expectCentre(46.6863, 7.8632, zoom: 5)
    fake.advance(1000)
    #expect(camera.isAtRest && camera.camera.zoom == 5)
  }

  @Test func aPinchKeepsThePointBetweenItsFingers() {
    let point = camera.camera.position(right: 0, below: 150)
    pinch(from: 80, to: 200, y: 150)
    let (x, y) = camera.camera.offset(of: point)
    #expect(abs(x) < 1e-5 && abs(y - 150) < 1e-5)
  }

  @Test func afterAPinchTheOtherFingerDragsOnlyBeyondTheSlop() {
    event(.began, 0, [(1, -40, 0), (2, 40, 0)])
    event(.moved, 100, [(1, -80, 0), (2, 80, 0)])
    event(.ended, 110, [(2, 80, 0)])
    event(.moved, 120, [(1, -76, 0)])
    expectCentre(46.6863, 7.8632, zoom: 13)
    event(.moved, 140, [(1, -20, 0)])
    #expect(abs(camera.camera.offset(of: start.centre).x - 60) < 1e-6)
    event(.ended, 400, [(1, -20, 0)])
    fake.advance(1000)
    #expect(abs(camera.camera.zoom - 13) < 1e-9)
  }

  @Test func aRotationAndATiltDoNothing() {
    var told = 0
    gestures.onGesture { told += 1 }
    for (dx, dy) in [(0.0, 60.0), (43, 43), (60, 0)] {
      event(dy == 60 ? .began : .moved, dx, [(1, dx, dy), (2, -dx, -dy)])
    }
    event(.ended, 100, [(1, 60, 0), (2, -60, 0)])
    event(.began, 1000, [(3, -40, 0), (4, 40, 0)])
    for i in 1...10 { event(.moved, 1000 + Double(i) * 16, [(3, -40, -10 * Double(i)), (4, 40, -10 * Double(i))]) }
    event(.ended, 1200, [(3, -40, -100), (4, 40, -100)])
    fake.advance(1000)
    #expect(camera.camera == start && told == 0)
  }

  @Test func aTapCentresTheMapWhenNoSecondOneFollows() {
    tap(80, -40)
    fake.advance(249)
    #expect(camera.camera == start && !camera.isInMotion)
    fake.advance(1)
    #expect(camera.isInMotion)
    fake.advance(300)
    expectCentre(46.691010, 7.876933)
  }

  /// Decision I39: VIEW-6 names no exception for a map that still runs on after a fling.
  @Test func aTapThatStopsAFlingCentresTheMapToo() {
    drag(-100, 0, rest: 0)
    fake.advance(100)
    #expect(camera.isInMotion)
    let held = camera.camera
    tap(80, -40, at: 1000)
    let point = held.position(right: 80, below: -40)
    #expect(camera.camera == held && !camera.isInMotion)
    fake.advance(1000)
    expectCentre(point.lat, point.lon)
  }

  @Test func aDoubleTapZoomsInAboutItsPoint() {
    tap(80, -40)
    tap(82, -40, at: 150, id: 2)
    let point = start.position(right: 82, below: -40)
    fake.advance(200)
    #expect(camera.camera.zoom == 13 && !camera.isInMotion)
    #expect(abs(camera.camera.offset(of: point).x - 82) < 1e-5)
    let zoomed = camera.camera
    fake.advance(1000)
    #expect(camera.camera == zoomed)
  }

  @Test func twoQuickDoubleTapsZoomByTwoWholeLevels() {
    tap(0, 0)
    tap(0, 0, at: 100, id: 2)
    fake.advance(80)
    #expect(camera.isInMotion)
    tap(0, 0, at: 230, id: 3)
    #expect(camera.camera.zoom == 13)
    tap(0, 0, at: 330, id: 4)
    fake.advance(1000)
    #expect(camera.camera.zoom == 14)
  }

  @Test func aDoubleTapAtTheHighestZoomChangesNothing() {
    let highest = Camera(centre: start.centre, zoom: 17)
    camera.set(highest, animated: false)
    tap(50, 50)
    tap(50, 50, at: 150)
    fake.advance(1000)
    #expect(camera.camera == highest)
  }

  @Test func twoTapsThatAreNoDoubleTap() {
    tap(100, 0)
    fake.advance(251)
    // Too late: each centres the map.
    tap(100, 0, at: 400)
    fake.advance(1000)
    #expect(camera.camera.zoom == 12)
    // Too far apart: the last one counts.
    camera.set(start, animated: false)
    tap(-100, 0, at: 5000)
    tap(100, 0, at: 5100)
    fake.advance(1000)
    expectCentre(46.6863, 7.880366)
  }

  @Test func whatIsNoTap() {
    var told = 0
    gestures.onGesture { told += 1 }
    tap(100, 0, holding: 600)
    event(.began, 1000, [(1, 100, 0)])
    event(.cancelled, 1050, [(1, 100, 0)])
    fake.advance(1000)
    #expect(camera.camera == start && told == 0)
  }

  @Test func aTapWithTwoFingersZoomsOut() {
    event(.began, 0, [(1, -30, 0)])
    event(.began, 10, [(2, 30, 0)])
    event(.ended, 60, [(1, -30, 0)])
    event(.ended, 70, [(2, 30, 0)])
    fake.advance(1000)
    expectCentre(46.6863, 7.8632, zoom: 11)
    // Both in one event, and with a third one it is none.
    event(.began, 2000, [(1, -30, 0), (2, 30, 0)])
    event(.ended, 2050, [(1, -30, 0), (2, 30, 0)])
    fake.advance(1000)
    #expect(camera.camera.zoom == 10)
    event(.began, 4000, [(1, -30, 0), (2, 30, 0), (3, 0, 60)])
    event(.ended, 4050, [(1, -30, 0), (2, 30, 0), (3, 0, 60)])
    fake.advance(1000)
    #expect(camera.camera.zoom == 10)
  }

  @Test func everyGestureAndEveryTapIsToldOnce() {
    var told = 0
    gestures.onGesture { told += 1 }
    drag(-100, 0)
    #expect(told == 1)
    pinch(from: 80, to: 160)
    #expect(told == 2)
    tap(0, 0)
    #expect(told == 3)
  }

  @Test func leavesNoTimerBehind() {
    tap(100, 0)
    gestures.shutDown()
    #expect(fake.clock.waiting.isEmpty)
  }
}
