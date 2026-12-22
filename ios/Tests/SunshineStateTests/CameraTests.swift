import SunshineCore
import SunshinePlatform
import Testing

@testable import SunshineState

/// The map's limits (EARTH-2, EARTH-4), its motions (LOOK-4) and its rest (VIEW-8).
@MainActor
struct CameraTests {
  private let fake = FakePlatform()
  private let state: CameraState
  private let interlaken = Camera(centre: LatLon(lat: 46.6863, lon: 7.8632), zoom: 12)
  private let lauterbrunnen = Camera(centre: LatLon(lat: 46.5935, lon: 7.9091), zoom: 12)

  init() {
    state = CameraState(platform: fake.platform)
  }

  private func isNear(_ a: Camera, _ b: Camera, degrees: Double = 1e-7) -> Bool {
    abs(a.centre.lat - b.centre.lat) < degrees && abs(a.centre.lon - b.centre.lon) < degrees
      && abs(a.zoom - b.zoom) < 1e-9
  }

  @Test func theFirstPlaceIsNoMove() {
    var rests: [Camera] = []
    state.onRest { rests.append($0) }
    state.viewChanged(widthPt: 393, heightPt: 852)
    #expect(rests.isEmpty && !state.isPlaced)
    // Also where it is the place that the camera has from the beginning.
    state.set(.alpsOverview, animated: false)
    #expect(rests == [.alpsOverview] && state.isAtRest && state.isPlaced)
    #expect(fake.clock.waiting.isEmpty)
  }

  @Test(arguments: [
    (89.0, 10.0, 12.0, Earth.latitudeLimit, 10.0, 12.0), (-89, 10, 12, -Earth.latitudeLimit, 10, 12),
    (46, 190, 4, 46, -170, 5), (46, -181, 18, 46, 179, 17), (46, 8, 12.4, 46, 8, 12.4),
  ])
  func holdsToTheMap(
    _ lat: Double, _ lon: Double, _ zoom: Double, _ toLat: Double, _ toLon: Double, _ toZoom: Double
  ) {
    state.set(Camera(centre: LatLon(lat: lat, lon: lon), zoom: zoom), animated: false)
    #expect(state.camera == Camera(centre: LatLon(lat: toLat, lon: toLon), zoom: toZoom))
  }

  @Test func restsAfterItsLastMove() {
    state.set(interlaken, animated: false)
    var rests: [Int64] = []
    let start = fake.clock.now
    state.onRest { _ in rests.append(fake.clock.now - start) }
    state.set(lauterbrunnen, animated: false)
    #expect(!state.isAtRest)
    fake.advance(100)
    state.set(interlaken, animated: false)
    // A call that moves nothing is no move.
    fake.advance(150)
    state.set(interlaken, animated: false)
    fake.advance(1000)
    #expect(rests == [300] && state.isAtRest)
  }

  @Test func movesToAPlaceWithinItsTime() {
    state.set(interlaken, animated: false)
    var moves: [Camera] = []
    var rests: [Int64] = []
    let start = fake.clock.now
    state.onMove { moves.append($0) }
    state.onRest { _ in rests.append(fake.clock.now - start) }
    state.set(lauterbrunnen, animated: true)
    #expect(state.camera == interlaken && state.destination == lauterbrunnen && state.isInMotion)
    fake.advance(299)
    #expect(state.camera != lauterbrunnen)
    fake.advance(1)
    #expect(state.camera == lauterbrunnen && !state.isInMotion)
    fake.advance(1000)
    #expect(rests == [500])
    #expect(moves.count > 10)
    #expect(zip(moves, moves.dropFirst()).allSatisfy { $0.centre.lat > $1.centre.lat })
    #expect(moves.allSatisfy { $0.zoom == 12 })
  }

  @Test func aZoomStepIsShorterAndKeepsItsCentre() {
    state.set(interlaken, animated: false)
    state.zoomIn()
    fake.advance(100)
    #expect(state.camera.zoom > 12 && state.camera.zoom < 13)
    #expect(isNear(state.camera, Camera(centre: interlaken.centre, zoom: state.camera.zoom)))
    // A second one goes on from where the first one leads.
    state.zoomIn()
    fake.advance(200)
    #expect(isNear(state.camera, Camera(centre: interlaken.centre, zoom: 14)))
    state.zoomOut()
    fake.advance(200)
    #expect(isNear(state.camera, Camera(centre: interlaken.centre, zoom: 13)))
  }

  @Test func aNewCallEndsAMotion() {
    state.set(interlaken, animated: false)
    state.set(lauterbrunnen, animated: true)
    fake.advance(100)
    state.set(.alpsOverview, animated: false)
    fake.advance(1000)
    #expect(state.camera == .alpsOverview)
    state.set(interlaken, animated: true)
    fake.advance(100)
    state.stop()
    let stopped = state.camera
    fake.advance(1000)
    #expect(state.camera == stopped && stopped != interlaken && state.destination == stopped && state.isAtRest)
  }

  @Test func withReducedMotionItIsThereAtOnce() {
    fake.system.change(reduceMotion: true)
    state.set(interlaken, animated: false)
    state.set(lauterbrunnen, animated: true)
    #expect(state.camera == lauterbrunnen && !state.isInMotion)
  }

  @Test func goesTheShortWayRoundTheWorld() {
    state.set(Camera(centre: LatLon(lat: 0, lon: 179), zoom: 6), animated: false)
    state.set(Camera(centre: LatLon(lat: 0, lon: -179), zoom: 6), animated: true)
    fake.advance(100)
    #expect(abs(state.camera.centre.lon) > 179)
    fake.advance(300)
    #expect(state.camera.centre.lon == -179)
  }

  @Test func anotherSizeKeepsTheCentre() {
    state.set(interlaken, animated: false)
    var rests = 0
    state.onRest { _ in rests += 1 }
    state.viewChanged(widthPt: 393, heightPt: 852)
    state.viewChanged(widthPt: 393, heightPt: 852)
    state.viewChanged(widthPt: 852, heightPt: 393)
    #expect(state.camera == interlaken && rests == 2)
    // While the map moves, its rest is still to come.
    state.set(lauterbrunnen, animated: false)
    state.viewChanged(widthPt: 393, heightPt: 852)
    #expect(rests == 2)
    fake.advance(200)
    #expect(rests == 3)
  }

  @Test func leavesNoTimerBehind() {
    state.set(interlaken, animated: false)
    state.set(lauterbrunnen, animated: false)
    state.set(interlaken, animated: true)
    state.shutDown()
    #expect(fake.clock.waiting.isEmpty)
  }

  /// EARTH-4: 100 pt of a world 512 · 2^12 pt wide.
  @Test func pointsAndPositions() {
    let p = interlaken.position(right: 100, below: 0)
    #expect(abs(p.lon - 7.880366) < 1e-6 && abs(p.lat - 46.6863) < 1e-9)
    let (x, y) = interlaken.offset(of: interlaken.position(right: 80, below: -40))
    #expect(abs(x - 80) < 1e-6 && abs(y + 40) < 1e-6)
  }

  @Test func aZoomKeepsItsPointInPlace() {
    let point = interlaken.position(right: 80, below: -40)
    for zoom in [9.5, 12, 13, 17, 20] {
      let (x, y) = interlaken.zoomed(to: zoom, aboutRight: 80, below: -40).offset(of: point)
      #expect(abs(x - 80) < 1e-5 && abs(y + 40) < 1e-5)
    }
    let end = interlaken.zoomed(to: 13, aboutRight: 80, below: -40)
    let (x, y) = interlaken.towards(end, 0.3).offset(of: point)
    #expect(abs(x - 80) < 1e-5 && abs(y + 40) < 1e-5)
  }
}
