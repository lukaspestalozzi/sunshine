// Who the app is: for the User-Agent of every request (NETW-2) and for About (CFG-3). The version
// and the bundle identifier of the app targets are those of `ios/project.yml`, which must say the
// same.
public enum Identity {
  public static let name = "Sunshine"
  public static let version = "0.1.0"
  public static let bundleID = "com.sunshine.app"
}
