import UniformTypeIdentifiers
import WebKit

/// Answers the page's requests to its own address: its files, and tiles from the gate
/// (`app/src/platform/shell.ts`).
@MainActor
final class PageAddress: NSObject, WKURLSchemeHandler {
    static let scheme = "sunshine"
    static let page = URL(string: "sunshine://app/dist/index.html")!

    private let gate: Gate
    private var requests: [ObjectIdentifier: Gate.Request] = [:]

    init(gate: Gate) {
        self.gate = gate
    }

    func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
        let url = task.request.url!
        let parts = url.pathComponents.dropFirst()
        if let tile = Self.tile(parts) {
            requests[ObjectIdentifier(task)] = gate.get(tile) { [weak self] answer in
                self?.requests[ObjectIdentifier(task)] = nil
                switch answer {
                case .tile(let data): Self.finish(task, 200, "image/png", data)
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
        if let request = requests.removeValue(forKey: ObjectIdentifier(task)) { gate.drop(request) }
    }

    /// `<folder>/tiles/<source>/<z>/<x>/<y>`
    private static func tile(_ parts: ArraySlice<String>) -> URL? {
        let parts = Array(parts.dropFirst())
        guard parts.count == 5, parts[0] == "tiles" else { return nil }
        let numbers = parts[2...].compactMap { Int($0) }
        guard numbers.count == 3 else { return nil }
        return Servers.tile(source: parts[1], z: numbers[0], x: numbers[1], y: numbers[2])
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
