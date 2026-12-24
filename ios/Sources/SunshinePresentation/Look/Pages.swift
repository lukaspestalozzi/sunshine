// The page host's model (VIEW-1, VIEW-2, decision I2): which pages are drawn and where, while one
// slides in from the right or leaves to the right, and the swipe from the left edge, recognised from
// touch samples on the app's clock (APPLE-3, design D5.5).
import Observation
import SunshinePlatform
import SunshineState

/// A page as it is drawn.
public struct PageLayer: Sendable, Hashable, Identifiable {
  public var page: Page
  /// How far right of its place it stands, as a share of the window's width: 0 in place, 1 outside.
  public var offset: Double
  /// The page that the user is on; the other one is only seen.
  public var isCurrent: Bool

  public var id: Page { page }

  public init(page: Page, offset: Double, isCurrent: Bool) {
    self.page = page
    self.offset = offset
    self.isCurrent = isCurrent
  }
}

@MainActor @Observable public final class PagesModel {
  /// The pages from the back to the front: one at rest, two while one moves.
  public private(set) var layers: [PageLayer]

  @ObservationIgnored private let router: Router
  @ObservationIgnored private let platform: Platform
  @ObservationIgnored private let motion: Motion
  @ObservationIgnored private var page: Page
  @ObservationIgnored private var swipe: EdgeSwipe?
  /// Called whenever the page has come to rest in its place.
  @ObservationIgnored var onRest: (@MainActor () -> Void)?

  init(_ app: AppState) {
    router = app.router
    platform = app.platform
    motion = Motion(app.platform, label: "page")
    page = app.router.page
    layers = [PageLayer(page: app.router.page, offset: 0, isCurrent: true)]
    app.router.onPage { [weak self] in self?.show($0) }
    app.router.onShutDown { [motion] in motion.stop() }
  }

  /// The router has changed the page.
  private func show(_ next: Page) {
    let last = page
    page = next
    swipe = nil
    // A return after the system ended the app is no answer to the user: nothing moves (VIEW-4).
    guard !router.isRestoring else {
      motion.stop()
      return rest()
    }
    if next.depth > last.depth {
      // One that was just leaving comes back from where it is.
      let start = layers.first { $0.page == next }?.offset ?? 1
      move(from: start, to: 0) {
        [PageLayer(page: last, offset: 0, isCurrent: false), PageLayer(page: next, offset: $0, isCurrent: true)]
      }
    } else {
      // A page that a swipe has moved goes on from there.
      let start = layers.first { $0.page == last }?.offset ?? 0
      move(from: start, to: 1) {
        [PageLayer(page: next, offset: 0, isCurrent: true), PageLayer(page: last, offset: $0, isCurrent: false)]
      }
    }
  }

  private func move(from: Double, to: Double, _ layers: @escaping @MainActor (Double) -> [PageLayer]) {
    self.layers = layers(from)
    motion.move(from: from, to: to, { [weak self] in self?.layers = layers($0) }, then: { [weak self] in self?.rest() })
  }

  private func rest() {
    layers = [PageLayer(page: page, offset: 0, isCurrent: true)]
    onRest?()
  }

  /// Whether a page is on its way.
  var isMoving: Bool { motion.isRunning }

  // MARK: The swipe from the left edge

  /// The fingers of one event, in pt of the window. Whether the swipe has the finger now: the controls
  /// under it then lose their touch.
  @discardableResult
  public func touches(_ samples: [TouchSample], widthPt: Double) -> Bool {
    for sample in samples { touch(sample, width: max(1, widthPt)) }
    return swipe?.isDragging ?? false
  }

  /// Whether a finger is down that may become the swipe.
  public var isWatching: Bool { swipe != nil }

  /// The platform has taken the finger away, also without a last sample: a swipe that has not gone back
  /// yet does not.
  public func fingerLeft() {
    if swipe != nil { giveUp() }
  }

  /// A sample of a finger at the clock's time.
  public func sample(id: Int, phase: TouchPhase, x: Double, y: Double, realMs: Double) -> TouchSample {
    TouchSample(id: id, phase: phase, x: x, y: y, at: platform.clock.now, realMs: realMs)
  }

  private func touch(_ sample: TouchSample, width: Double) {
    if sample.phase == .began {
      // A second finger ends the swipe.
      if swipe != nil { return giveUp() }
      // The map has no back, and its own drag may begin at the edge.
      if page.up != nil, !motion.isRunning { swipe = EdgeSwipe(sample) }
      return
    }
    guard var swipe, swipe.id == sample.id else { return }
    let state = swipe.follow(sample)
    self.swipe = swipe
    switch state {
    case .waiting: break
    case .dragging: drag(to: swipe.travel / width)
    case .failed: self.swipe = nil
    case .cancelled: giveUp()
    case .ended:
      let isBack = swipe.goesBack(width: width)
      self.swipe = nil
      if isBack { router.back() } else { putBack() }
    }
  }

  /// The page follows the finger, and the page below it shows (LOOK-4). A dialog stands still: the
  /// swipe closes it when the finger leaves, as `Router.back()` does.
  private func drag(to share: Double) {
    guard router.dialog == nil, let below = page.up else { return }
    layers = [
      PageLayer(page: below, offset: 0, isCurrent: false),
      PageLayer(page: page, offset: min(1, max(0, share)), isCurrent: true),
    ]
  }

  private func giveUp() {
    swipe = nil
    putBack()
  }

  /// The page returns to its place.
  private func putBack() {
    guard layers.count == 2, let front = layers.last, let below = page.up, front.isCurrent else { return }
    let page = page
    move(from: front.offset, to: 0) {
      [PageLayer(page: below, offset: 0, isCurrent: false), PageLayer(page: page, offset: $0, isCurrent: true)]
    }
  }
}

/// One finger that came down at the left edge.
struct EdgeSwipe {
  enum State { case waiting, dragging, failed, ended, cancelled }

  /// How near the edge it must begin, how far it moves before it counts, and how fast it leaves when
  /// it goes back from less than half the way.
  static let edge = 24.0
  static let slop = 8.0
  static let speed = 300.0
  /// The last part of the way that the speed is taken from.
  static let speedMs = 100.0

  let id: Int
  private let startX, startY: Double
  private var path: [(x: Double, ms: Double)]
  private(set) var isDragging = false

  /// nil: it did not begin at the edge.
  init?(_ sample: TouchSample) {
    guard sample.x >= 0, sample.x <= Self.edge else { return nil }
    id = sample.id
    startX = sample.x
    startY = sample.y
    path = [(sample.x, sample.realMs)]
  }

  /// To the right from where it began, in pt.
  var travel: Double { (path.last?.x ?? startX) - startX }

  mutating func follow(_ sample: TouchSample) -> State {
    if sample.phase == .cancelled { return isDragging ? .cancelled : .failed }
    path.append((sample.x, sample.realMs))
    if !isDragging {
      let (dx, dy) = (sample.x - startX, sample.y - startY)
      if max(abs(dx), abs(dy)) <= Self.slop { return sample.phase == .ended ? .failed : .waiting }
      guard dx > abs(dy) else { return .failed }
      isDragging = true
    }
    return sample.phase == .ended ? .ended : .dragging
  }

  /// Whether the finger that has left meant back: it is past the middle and not on its way back, or it
  /// left to the right with speed.
  func goesBack(width: Double) -> Bool {
    guard let last = path.last else { return false }
    let first = path.first { last.ms - $0.ms <= Self.speedMs } ?? last
    let velocity = last.ms > first.ms ? (last.x - first.x) / (last.ms - first.ms) * 1000 : 0
    if velocity <= -Self.speed { return false }
    return velocity >= Self.speed || travel > width / 2
  }
}
