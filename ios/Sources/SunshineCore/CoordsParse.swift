// FIND-6. Stubs: package 14 writes the bodies.

public struct TypedCoordinates: Sendable {
  public var position: LatLon
  public var title: String

  public init(position: LatLon, title: String) {
    self.position = position
    self.title = title
  }
}

public func parseCoordinates(_ text: String) -> TypedCoordinates? { nil }
