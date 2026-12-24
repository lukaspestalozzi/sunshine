// The Material Symbols of the app (LOOK-2): each is an image set of the same name in
// `ios/App/Assets.xcassets/Symbols/`. A new one needs its SVG there and its row in
// `ios/licences/manifest.json`; `LookTests` compares the three.

public enum MaterialSymbol: String, Sendable, CaseIterable {
  case arrowBack = "arrow_back"
  case close
  case delete
  case expandLess = "expand_less"
  case expandMore = "expand_more"
  case info
  case locationSearching = "location_searching"
  case myLocation = "my_location"
  case search
  case settings

  /// The name of the set (STEPS 10.3).
  public static let set = "Material Symbols Rounded"
}
