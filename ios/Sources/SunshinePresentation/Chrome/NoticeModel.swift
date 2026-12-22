// The short notice of the location button, above the panel (POS-2, POS-3): one text, and the action
// `Settings` where access or the location is off. A swipe to a side takes it away.
import Observation
import SunshinePlatform
import SunshineState

@MainActor @Observable public final class NoticeModel {
  public let notice: Element
  /// Its named action is the swipe for assistive technology.
  public let text = Element(.unnamed, .text)
  public let action = Element(.locationNoticeAction, .button, text: "Settings")
  /// How far a finger has pulled it to the side, in pt.
  public private(set) var pulled = 0.0

  @ObservationIgnored private let app: AppState
  @ObservationIgnored private var pull: (id: Int, startX: Double, lastX: Double, lastMs: Double, speed: Double)?

  public init(_ app: AppState) {
    self.app = app
    text.isAnnounced = true
    text.actions = ["Dismiss"]
    notice = Element(.locationNotice, .group, children: [text, action])
    notice.isShown = false
    action.onActivate = { [app] in app.location.tapNoticeAction() }
    text.onAction = { [weak self] _ in self?.dismiss() }
    app.location.onChange { [weak self] in self?.show() }
  }

  /// The user has swiped the notice away (POS-3).
  public func dismiss() { app.location.dismissNotice() }

  private func show() {
    let shown = app.location.notice
    if notice.isShown != (shown != nil) { notice.isShown = shown != nil }
    guard let shown else {
      // The text is empty while there is no notice: the same one again is read out again.
      pull = nil
      pulled = 0
      text.text = ""
      return
    }
    let next =
      switch shown {
      case .accessOff: "Location access is off for Sunshine."
      case .locationOff: "Location is switched off."
      case .approximateOnly: "Approximate location only. Allow precise location for your exact position."
      }
    if text.text != next { text.text = next }
    // The approximate access works, and its notice is the text alone (APPLE-2's scenarios).
    let hasAction = shown != .approximateOnly
    if action.isShown != hasAction { action.isShown = hasAction }
  }

  // MARK: The swipe

  /// The fingers of one event on the notice, in pt of the window. `width`: the notice's.
  public func touches(_ samples: [TouchSample], width: Double) {
    for sample in samples {
      if sample.phase == .began {
        if pull == nil { pull = (sample.id, sample.x, sample.x, sample.realMs, 0) }
        continue
      }
      guard var pull, pull.id == sample.id else { continue }
      if sample.realMs > pull.lastMs { pull.speed = (sample.x - pull.lastX) / (sample.realMs - pull.lastMs) * 1000 }
      pull.lastX = sample.x
      pull.lastMs = sample.realMs
      self.pull = pull
      let way = sample.x - pull.startX
      pulled = way
      guard sample.phase == .ended || sample.phase == .cancelled else { continue }
      self.pull = nil
      pulled = 0
      // Far enough, or fast to the side to which it has been pulled.
      let isFast = abs(way) > EdgeSwipe.slop && abs(pull.speed) >= EdgeSwipe.speed && way * pull.speed > 0
      if sample.phase == .ended, abs(way) > width / 3 || isFast { dismiss() }
    }
  }

  /// A sample of a finger at the clock's time.
  public func sample(id: Int, phase: TouchPhase, x: Double, y: Double, realMs: Double) -> TouchSample {
    TouchSample(id: id, phase: phase, x: x, y: y, at: app.platform.clock.now, realMs: realMs)
  }
}
