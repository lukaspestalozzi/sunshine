import UniformTypeIdentifiers
import WebKit

/// Answers the page's requests to its own address: its files, and what it asks the shell for by a path
/// (`app/src/platform/shell.ts`).
@MainActor
final class PageAddress: NSObject, WKURLSchemeHandler {
    static let scheme = "sunshine"
    static let page = URL(string: "sunshine://app/dist/index.html")!

    /// The tests put others in their place.
    var services: Services
    /// What drops each question that has no answer yet.
    private var open: [ObjectIdentifier: () -> Void] = [:]

    init(_ services: Services) {
        self.services = services
    }

    func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
        let url = task.request.url!
        // What the page asks for stands behind the folder of its own files, however deep that one lies.
        let steps = Array(url.pathComponents.drop { !["tiles", "stored", "search", "shelves"].contains($0) })
        switch steps.first {
        case "tiles", "stored":
            let numbers = steps.dropFirst(2).compactMap { Int($0) }
            guard numbers.count == 3, let source = TileSource(rawValue: steps[1]) else { preconditionFailure("Not a tile: \(url)") }
            let (tiles, id) = (services.tiles[source]!, TileId(z: numbers[0], x: numbers[1], y: numbers[2]))
            let give: (TileAnswer) -> Void = { [weak self] in
                switch $0 {
                case .tile(let data, let origin): self?.answer(task, "image/\(source.type)", data, from: origin)
                case .notPublished: self?.answer(task, 404)
                case .unavailable: self?.answer(task, 503)
                }
            }
            if steps[0] == "tiles" {
                open[ObjectIdentifier(task)] = tiles.get(id, answer: give).drop
            } else {
                open[ObjectIdentifier(task)] = {}
                tiles.stored(id, answer: give)
            }
        case "search":
            let request = services.photon.get(url.query(percentEncoded: true)!) { [weak self] text in
                if let text { self?.answer(task, Self.text, text, from: .network) } else { self?.answer(task, 503) }
            }
            open[ObjectIdentifier(task)] = request.drop
        case "shelves":
            guard steps.count == 2, let shelf = Shelf(rawValue: steps[1]) else { preconditionFailure("Not a shelf: \(url)") }
            open[ObjectIdentifier(task)] = {}
            if let key = url.query(percentEncoded: true) {
                services.shelves.get(shelf, key) { [weak self] text in
                    if let text { self?.answer(task, Self.text, Data(text.utf8), from: .storage) } else { self?.answer(task, 404) }
                }
            } else {
                services.shelves.all(shelf) { [weak self] texts in
                    self?.answer(task, Self.text, Data(texts.joined(separator: "\n").utf8), from: .storage)
                }
            }
        default:
            if let file = Self.file(url), let data = try? Data(contentsOf: file) {
                Self.finish(task, 200, Self.mimeType(file), data)
            } else {
                Self.finish(task, 404)
            }
        }
    }

    func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) {
        open.removeValue(forKey: ObjectIdentifier(task))?()
    }

    private static let text = "text/plain; charset=utf-8"

    private func answer(_ task: any WKURLSchemeTask, _ type: String, _ data: Data, from origin: Origin) {
        // The page may have dropped it.
        guard open.removeValue(forKey: ObjectIdentifier(task)) != nil else { return }
        Self.finish(task, 200, type, data, ["Sunshine-From": origin.rawValue])
    }

    private func answer(_ task: any WKURLSchemeTask, _ status: Int) {
        guard open.removeValue(forKey: ObjectIdentifier(task)) != nil else { return }
        Self.finish(task, status)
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
