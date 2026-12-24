// The sheet host's model (decision I2): the dialog that is drawn, how far it has come up, and the
// swipe down on its handle. The router says which dialog is open; one that was closed is still drawn
// until it has gone.
import Observation
import SunshinePlatform
import SunshineState

/// Where a dialog stands in the window.
public struct SheetPlace: Sendable, Hashable {
  /// A card in the middle; otherwise a sheet at the bottom edge over the whole width.
  public var isCard: Bool
  public var maxWidth, maxHeight: Double

  /// From here on a window is wide (decision 2).
  static let wide = 600.0
  static let cardWidth = 480.0

  public init(window: LayoutSize, insets: LayoutInsets) {
    isCard = window.width >= Self.wide
    let height = window.height - insets.top - Metrics.gap
    let width = window.width - insets.left - insets.right
    maxWidth = max(0, isCard ? min(Self.cardWidth, width - 2 * Metrics.padding) : window.width)
    maxHeight = max(0, isCard ? height - insets.bottom - Metrics.gap : height)
  }
}

@MainActor @Observable public final class SheetModel {
  /// The dialog that is drawn, from its opening until it has gone.
  public private(set) var dialog: Dialog?
  /// How much of it has come up: 1 in place.
  public private(set) var share = 0.0
  /// How far down a finger has pulled it, in pt.
  public private(set) var pulled = 0.0

  @ObservationIgnored private let router: Router
  @ObservationIgnored private let platform: Platform
  @ObservationIgnored private let motion: Motion
  /// Called when a dialog stands in its place, and when it has gone.
  @ObservationIgnored var onRest: (@MainActor () -> Void)?
  @ObservationIgnored private var pull: (id: Int, startY: Double, lastY: Double, lastMs: Double, speed: Double)?

  init(_ app: AppState) {
    router = app.router
    platform = app.platform
    motion = Motion(app.platform, label: "dialog")
    app.router.onDialog { [weak self] in self?.show($0) }
    app.router.onShutDown { [motion] in motion.stop() }
  }

  /// Whether the dialog that is drawn is open; one that is leaving takes no touch.
  public var isOpen: Bool { dialog != nil && router.dialog == dialog }

  /// Whether a dialog is on its way.
  var isMoving: Bool { motion.isRunning }

  private func show(_ next: Dialog?) {
    pull = nil
    if let next {
      dialog = next
      pulled = 0
      guard !router.isRestoring else {
        motion.stop()
        share = 1
        return
      }
      motion.move(from: share, to: 1, { [weak self] in self?.share = $0 }, then: { [weak self] in self?.onRest?() })
    } else {
      motion.move(
        from: share, to: 0, { [weak self] in self?.share = $0 },
        then: { [weak self] in
          self?.dialog = nil
          self?.pulled = 0
          self?.onRest?()
        })
    }
  }

  /// The fingers of one event on the handle, in pt of the window. `height`: the sheet's.
  public func touches(_ samples: [TouchSample], height: Double) {
    for sample in samples {
      if sample.phase == .began {
        if pull == nil, isOpen, !motion.isRunning { pull = (sample.id, sample.y, sample.y, sample.realMs, 0) }
        continue
      }
      guard var pull, pull.id == sample.id else { continue }
      if sample.realMs > pull.lastMs { pull.speed = (sample.y - pull.lastY) / (sample.realMs - pull.lastMs) * 1000 }
      pull.lastY = sample.y
      pull.lastMs = sample.realMs
      self.pull = pull
      pulled = max(0, sample.y - pull.startY)
      guard sample.phase == .ended || sample.phase == .cancelled else { continue }
      self.pull = nil
      let isAway = pulled > height / 3 || (pulled > EdgeSwipe.slop && pull.speed >= EdgeSwipe.speed)
      if sample.phase == .ended, isAway {
        router.dismissDialog()
      } else {
        motion.move(from: pulled, to: 0, { [weak self] in self?.pulled = $0 })
      }
    }
  }

  /// A sample of a finger at the clock's time.
  public func sample(id: Int, phase: TouchPhase, x: Double, y: Double, realMs: Double) -> TouchSample {
    TouchSample(id: id, phase: phase, x: x, y: y, at: platform.clock.now, realMs: realMs)
  }
}
