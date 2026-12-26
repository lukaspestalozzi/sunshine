import Foundation

/// The servers of SRC-1, and how the app introduces itself to them (NETW-2).
enum Servers {
    static func tile(source: String, z: Int, x: Int, y: Int) -> URL {
        precondition(source == "map", "Unknown source: \(source)")
        return URL(string: "\(map)/\(z)/\(x)/\(y).png")!
    }

    #if TESTING
    private static let map = "http://127.0.0.1:8123"
    #else
    private static let map = "https://tile.opentopomap.org"
    #endif

    static var userAgent: String {
        let bundle = Bundle.main
        let version = bundle.object(forInfoDictionaryKey: "CFBundleShortVersionString") as! String
        return "Sunshine/\(version) (iOS; \(bundle.bundleIdentifier!))"
    }
}
