// The names that the system takes from this app only: they begin with its bundle identifier (APPLE-1).
import Foundation

/// The bundle identifier with `end` after a full stop, as the `Info.plist` has it (ios/project.yml), whatever
/// identifier the app is built with. Every app has one.
func bundleName(_ end: String) -> String { (Bundle.main.bundleIdentifier ?? "") + "." + end }
