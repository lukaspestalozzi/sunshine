// The status card with the overlay's notice (OVL-2, OVL-6). Stub: package 28 writes the body.
import Observation

@MainActor @Observable public final class StatusCardModel {
  public let card: Element
  public let notice = Element(.overlayNotice, .text)

  public init(_ app: AppState) {
    notice.isAnnounced = true
    card = Element(.overlayStatusCard, .group, children: [notice])
    card.isShown = false
  }
}
