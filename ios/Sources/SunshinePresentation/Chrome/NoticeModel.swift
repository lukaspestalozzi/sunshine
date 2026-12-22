// The short notice of the location button, above the panel (POS-2, POS-3). Stub: package 29 writes
// the body.
import Observation

@MainActor @Observable public final class NoticeModel {
  public let notice: Element
  public let text = Element(.unnamed, .text)
  public let action = Element(.locationNoticeAction, .button, text: "Settings")

  @ObservationIgnored private let swipedAway: @MainActor () -> Void

  public init(_ app: AppState) {
    text.isAnnounced = true
    notice = Element(.locationNotice, .group, children: [text, action])
    notice.isShown = false
    action.onActivate = { [app] in app.location.tapNoticeAction() }
    swipedAway = { [app] in app.location.dismissNotice() }
  }

  /// The user has swiped the notice away (POS-3).
  public func dismiss() { swipedAway() }
}
