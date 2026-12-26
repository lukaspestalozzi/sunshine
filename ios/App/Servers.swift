import Foundation

/// A server of tiles (SRC-1) with the one gate to it (AD-4) and its limits (NETW-4, NETW-6).
@MainActor
final class Server {
    static let map = Server(
        "https://tile.opentopomap.org", "png", "image/png", Limits(inProgress: 20, silence: .seconds(10)))
    static let elevation = Server(
        "https://tiles.mapterhorn.com", "webp", "image/webp", Limits(inProgress: 5, silence: .seconds(20)))

    /// The page's names of the servers (`app/src/platform/port.ts`).
    static let named = ["map": map, "elevation": elevation]

    let gate: Gate
    let mimeType: String
    private let address: String
    private let fileExtension: String

    private init(_ address: String, _ fileExtension: String, _ mimeType: String, _ limits: Limits) {
        #if TESTING
            self.address = "http://127.0.0.1:8123"
        #else
            self.address = address
        #endif
        self.fileExtension = fileExtension
        self.mimeType = mimeType
        gate = Gate(userAgent: Self.userAgent, limits: limits)
    }

    func tile(z: Int, x: Int, y: Int) -> URL {
        URL(string: "\(address)/\(z)/\(x)/\(y).\(fileExtension)")!
    }

    /// How the app introduces itself (NETW-2).
    private static var userAgent: String {
        let bundle = Bundle.main
        let version = bundle.object(forInfoDictionaryKey: "CFBundleShortVersionString") as! String
        return "Sunshine/\(version) (iOS; \(bundle.bundleIdentifier!))"
    }
}
