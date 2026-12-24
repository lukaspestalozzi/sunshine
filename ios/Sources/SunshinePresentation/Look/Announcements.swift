// The status messages that assistive technology reads out without moving its focus (LOOK-5): the
// shown texts of the elements that say so. The root view compares them after a change.

/// A status message as it stands on the screen.
public struct Announcement: Sendable, Hashable {
  public var id: TestID
  public var text: String

  public init(id: TestID, text: String) {
    self.id = id
    self.text = text
  }
}

extension ScreenModel {
  /// The status messages on the screen, in reading order.
  public var announcements: [Announcement] {
    roots.flatMap(\.shownTree).filter(\.isAnnounced)
      .map { Announcement(id: $0.id, text: $0.visibleText) }
      .filter { !$0.text.isEmpty }
  }
}

/// What is read out after a change: every message that is new or has a new text.
public func newAnnouncements(_ before: [Announcement], _ now: [Announcement]) -> [String] {
  now.filter { !before.contains($0) }.map(\.text)
}
