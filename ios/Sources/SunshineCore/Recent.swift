// The recent entries of the search (FIND-8).

public enum RecentEntry: Hashable, Sendable, Codable {
  case place(Place)
  case text(String)

  /// Whether both are one entry: the same map object, or the same text ignoring case.
  fileprivate func isSame(as other: RecentEntry) -> Bool {
    switch (self, other) {
    case (.place(let a), .place(let b)): a.osmID == b.osmID
    case (.text(let a), .text(let b)): a.lowercased() == b.lowercased()
    default: false
    }
  }
}

/// The recent entries, the most recent first, after one more was recorded: at most 5, each once. An
/// entry that is there already moves to the top as it was first recorded; an empty text and typed
/// coordinates change nothing.
public func recording(_ entry: RecentEntry, in entries: [RecentEntry]) -> [RecentEntry] {
  var entry = entry
  if case .text(let text) = entry {
    let text = collapsedWhitespace(text)
    guard !text.isEmpty, parseCoordinates(text) == nil else { return entries }
    entry = .text(text)
  }
  let first = entries.first { $0.isSame(as: entry) } ?? entry
  return Array(([first] + entries.filter { !$0.isSame(as: entry) }).prefix(5))
}
