import UniformTypeIdentifiers
import WebKit

/// Answers the page's requests to its own address: its files, and tiles from the servers
/// (`app/src/platform/shell.ts`).
@MainActor
final class PageAddress: NSObject, WKURLSchemeHandler {
    static let scheme = "sunshine"
    static let page = URL(string: "sunshine://app/dist/index.html")!

    private var requests: [ObjectIdentifier: Gate.Request] = [:]

    func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
        let url = task.request.url!
        if let (server, tile) = Self.tile(url) {
            requests[ObjectIdentifier(task)] = server.gate.get(tile) { [weak self] answer in
                self?.requests[ObjectIdentifier(task)] = nil
                switch answer {
                case .tile(let data): Self.finish(task, 200, server.mimeType, data)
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
    private static func tile(_ url: URL) -> (Server, URL)? {
        let parts = Array(url.pathComponents.suffix(5))
        guard parts.first == "tiles" else { return nil }
        let numbers = parts[2...].compactMap { Int($0) }
        guard let server = Server.named[parts[1]], numbers.count == 3 else { preconditionFailure("Not a tile: \(url)") }
        return (server, server.tile(z: numbers[0], x: numbers[1], y: numbers[2]))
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

    private static func finish(_ task: any WKURLSchemeTask, _ status: Int, _ type: String = "text/plain", _ data: Data = Data()) {
        let headers = [
            "Content-Type": type,
            "Content-Length": String(data.count),
            // The page in the app may ask no server at all (AD-4).
            "Content-Security-Policy": "connect-src 'self'",
        ]
        task.didReceive(HTTPURLResponse(url: task.request.url!, statusCode: status, httpVersion: nil, headerFields: headers)!)
        task.didReceive(data)
        task.didFinish()
    }
}
