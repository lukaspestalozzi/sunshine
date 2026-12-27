import UniformTypeIdentifiers
import WebKit

/// Answers the page's requests to its own address: its files, and tiles from the servers
/// (`app/src/platform/shell.ts`).
@MainActor
final class PageAddress: NSObject, WKURLSchemeHandler {
    static let scheme = "sunshine"
    static let page = URL(string: "sunshine://app/dist/index.html")!

    /// The one gate to each server (AD-4). The tests put others in their place.
    var gates: [Server: Gate]
    private var requests: [ObjectIdentifier: Gate.Request] = [:]

    init(gates: [Server: Gate]) {
        self.gates = gates
    }

    func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
        let url = task.request.url!
        if let (server, tile) = Self.tile(url) {
            requests[ObjectIdentifier(task)] = gates[server]!.get(tile) { [weak self] answer in
                self?.requests[ObjectIdentifier(task)] = nil
                switch answer {
                case .tile(let data, let origin):
                    Self.finish(task, 200, "image/\(server.type)", data, ["Sunshine-From": origin.rawValue])
                case .notPublished: Self.finish(task, 404)
                case .unavailable: Self.finish(task, 503)
                }
            }
        } else if let file = Self.file(url), let data = try? Data(contentsOf: file) {
            Self.finish(task, 200, Self.mimeType(file), data)
        } else {
            Self.finish(task, 404)
        }
    }

    func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) {
        requests.removeValue(forKey: ObjectIdentifier(task))?.drop()
    }

    /// `…/tiles/<source>/<z>/<x>/<y>`
    private static func tile(_ url: URL) -> (Server, TileId)? {
        let parts = Array(url.pathComponents.suffix(5))
        guard parts.first == "tiles" else { return nil }
        let numbers = parts[2...].compactMap { Int($0) }
        guard let server = Server(rawValue: parts[1]), numbers.count == 3 else { preconditionFailure("Not a tile: \(url)") }
        return (server, TileId(z: numbers[0], x: numbers[1], y: numbers[2]))
    }

    /// A file of the page in the app's bundle.
    private static func file(_ url: URL) -> URL? {
        let root = Bundle.main.resourceURL!.standardizedFileURL
        let file = root.appending(path: url.path()).standardizedFileURL
        return file.path().hasPrefix(root.path()) ? file : nil
    }

    private static func mimeType(_ file: URL) -> String {
        UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
    }

    private static func finish(
        _ task: any WKURLSchemeTask, _ status: Int, _ type: String = "text/plain", _ data: Data = Data(), _ more: [String: String] = [:]
    ) {
        let headers = more.merging([
            "Content-Type": type,
            "Content-Length": String(data.count),
            // The page in the app may ask no server at all (AD-4).
            "Content-Security-Policy": "connect-src 'self'",
        ]) { $1 }
        task.didReceive(HTTPURLResponse(url: task.request.url!, statusCode: status, httpVersion: nil, headerFields: headers)!)
        task.didReceive(data)
        task.didFinish()
    }
}
