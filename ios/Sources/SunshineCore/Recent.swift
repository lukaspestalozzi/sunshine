// The recent entries of the search (FIND-8). Stub: package 16 writes the body.

public enum RecentEntry: Hashable, Sendable, Codable {
  case place(Place)
  case text(String)
}

/// The recent entries, the most recent first, after one more was recorded: at most 5, each once.
public func recording(_ entry: RecentEntry, in entries: [RecentEntry]) -> [RecentEntry] { entries }
