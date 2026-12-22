// The coordinates that the search recognises (FIND-6). Stub: package 16 writes the body.

/// Typed coordinates: where they are, and the typed values in their own format.
public struct TypedCoordinates: Sendable, Hashable {
  public var position: LatLon
  public var title: String

  public init(position: LatLon, title: String) {
    self.position = position
    self.title = title
  }
}

/// The coordinates that a text states; nil when it is searched as a name.
public func parseCoordinates(_ text: String) -> TypedCoordinates? { nil }
