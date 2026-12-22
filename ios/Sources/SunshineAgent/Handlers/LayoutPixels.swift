import SunshinePresentation

/// The agent's side of the steps 124 to 140, 226 to 233, 250. Bounds come from the snapshot, symbols
/// from the elements and pixels from the device (`Agent.readPixels`). Package 12.
enum LayoutPixelsHandlers {
  /// The reading `typeface-files`: the bundled files that draw the characters of a family (step 232),
  /// `none` where the app bundles no such family.
  @MainActor
  static func handle(_ agent: Agent, _ r: SideRequest) async throws -> SideResponse? {
    guard case .read(.other("typeface-files", let families)) = r else { return nil }
    guard let typeface = families.first.flatMap(Typeface.init(rawValue:)) else { return .answer(.none) }
    return .answer(.texts(typeface.files))
  }
}
