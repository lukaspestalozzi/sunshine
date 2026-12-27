import Foundation

/// Where a tile came from: whether a request was needed for it.
enum Origin: String {
    case network, storage
}

enum TileAnswer {
    case tile(Data, Origin)
    /// The server has no such tile: a 404, and nothing else (NETW-6).
    case notPublished
    case unavailable
}

struct Limits {
    /// NETW-4
    let inProgress: Int
    /// NETW-6: a request fails when no data has arrived for this long.
    let silence: Duration
}

/// Gives the tiles of a server: from its store where it may, else from the server, whose limits it keeps (AD-4, NETW-1
/// to NETW-9). The website has the same gate without a store in `app/src/platform/gate.ts`, and Android has it in
/// `Gate.kt`.
@MainActor
final class Gate: NSObject {
    /// NETW-6: a request fails when it has no connection after this long.
    private static let connecting = Duration.seconds(10)
    /// So long after the server's last word the phone still has a connection to it.
    private static let connectionKept = Duration.seconds(30)
    /// NETW-5: how long a tile is fresh when the server says nothing.
    private static let defaultFresh: TimeInterval = 7 * 24 * 60 * 60
    /// NETW-9: the pause after a 429 without `Retry-After`.
    private static let defaultPause = Duration.seconds(5)

    @MainActor
    final class Request {
        private unowned let gate: Gate
        fileprivate let id: TileId
        fileprivate let answer: (TileAnswer) -> Void
        fileprivate var isDropped = false
        /// The tile in the store, whose time has run out.
        fileprivate var kept: KeptTile?
        fileprivate var task: URLSessionDataTask?
        fileprivate var data = Data()
        fileprivate var silence: Task<Void, Never>?

        fileprivate init(gate: Gate, id: TileId, answer: @escaping (TileAnswer) -> Void) {
            self.gate = gate
            self.id = id
            self.answer = answer
        }

        /// Drops the request when it is no longer needed. One that still waits is never sent.
        func drop() {
            isDropped = true
            gate.waiting.removeAll { $0 === self }
            if let task {
                task.cancel()
                gate.end(task.taskIdentifier)
            }
        }
    }

    private let userAgent: String
    private let server: Server
    private let limits: Limits
    private let store: TileStore
    private let isOnline: () -> Bool
    private var waiting: [Request] = []
    private var inProgress: [Int: Request] = [:]
    private var pausedUntil = ContinuousClock.now
    private var wakeUp: Task<Void, Never>?
    /// The last word of the server: its certificate, or a part of an answer.
    private var heardAt: ContinuousClock.Instant?

    private lazy var session: URLSession = {
        let configuration = URLSessionConfiguration.default
        configuration.httpAdditionalHeaders = ["User-Agent": userAgent]
        // More than the gate lets through, so that the gate alone sets the limit.
        configuration.httpMaximumConnectionsPerHost = 2 * limits.inProgress
        // Only a backstop: the gate watches the time itself.
        configuration.timeoutIntervalForRequest = 30
        configuration.httpCookieStorage = nil
        // The store alone keeps tiles.
        configuration.urlCache = nil
        return URLSession(configuration: configuration, delegate: self, delegateQueue: .main)
    }()

    init(userAgent: String, server: Server, store: TileStore, isOnline: @escaping () -> Bool) {
        self.userAgent = userAgent
        self.server = server
        self.limits = server.limits
        self.store = store
        self.isOnline = isOnline
    }

    /// Gets a tile as soon as the limits allow it. `answer` is called once, unless the request is dropped.
    func get(_ id: TileId, answer: @escaping (TileAnswer) -> Void) -> Request {
        let request = Request(gate: self, id: id, answer: answer)
        Task {
            let kept = await store.find(id)
            if request.isDropped { return }
            if let kept, .now < kept.freshUntil || !isOnline() {
                answer(kept.answer(from: .storage))
            } else {
                // Without a kept tile the server is asked offline, too, in case the phone is wrong about its network.
                request.kept = kept
                waiting.append(request)
                pump()
            }
        }
        return request
    }

    /// Keeps at most this much from now on.
    func limitKept(_ bytes: Int64) {
        Task { await store.limit(bytes) }
    }

    /// Removes all kept tiles, and says whether that worked.
    func clearKept() async -> Bool {
        await store.clear()
    }

    private func pump() {
        wakeUp?.cancel()
        while !waiting.isEmpty, inProgress.count < limits.inProgress {
            if ContinuousClock.now < pausedUntil {
                wakeUp = Task { [pausedUntil] in
                    try? await Task.sleep(until: pausedUntil)
                    if !Task.isCancelled { pump() }
                }
                return
            }
            let request = waiting.removeFirst()
            let task = session.dataTask(with: message(request))
            request.task = task
            inProgress[task.taskIdentifier] = request
            watch(request)
            task.resume()
        }
    }

    /// NETW-5
    private func message(_ request: Request) -> URLRequest {
        var message = URLRequest(url: server.address(of: request.id))
        if let etag = request.kept?.etag {
            message.setValue(etag, forHTTPHeaderField: "If-None-Match")
        } else if let lastModified = request.kept?.lastModified {
            message.setValue(lastModified, forHTTPHeaderField: "If-Modified-Since")
        }
        return message
    }

    /// Fails the request when nothing is heard for too long, or when it gets no connection. The phone doesn't say when
    /// a request has one. But a new connection starts with the server's certificate, and an old one is known from the
    /// answers before.
    private func watch(_ request: Request) {
        request.silence?.cancel()
        request.silence = Task {
            try? await Task.sleep(for: Self.connecting)
            if let heardAt, heardAt + Self.connectionKept + Self.connecting > .now {
                try? await Task.sleep(for: limits.silence - Self.connecting)
            }
            if !Task.isCancelled { request.task?.cancel() }
        }
    }

    @discardableResult
    private func end(_ id: Int) -> Request? {
        guard let request = inProgress.removeValue(forKey: id) else { return nil }
        request.silence?.cancel()
        pump()
        return request
    }

    private func heard(_ id: Int, _ response: HTTPURLResponse) {
        heardAt = .now
        obeyPause(response)
        if let request = inProgress[id] { watch(request) }
    }

    private func heard(_ id: Int, _ data: Data) {
        heardAt = .now
        guard let request = inProgress[id] else { return }
        request.data.append(data)
        watch(request)
    }

    private func completed(_ id: Int, _ response: HTTPURLResponse?, failed: Bool) {
        guard let request = end(id) else { return }
        let tile = response.flatMap { read(request, $0, failed: failed) }
        Task {
            if let tile { await store.keep(request.id, tile) }
            if !request.isDropped { request.answer(tile?.answer(from: .network) ?? request.kept?.answer(from: .storage) ?? .unavailable) }
        }
    }

    /// What the server says about the tile, or nothing for a failure (NETW-6).
    private func read(_ request: Request, _ response: HTTPURLResponse, failed: Bool) -> KeptTile? {
        let etag = response.value(forHTTPHeaderField: "ETag")
        let lastModified = response.value(forHTTPHeaderField: "Last-Modified")
        let freshUntil = Self.freshUntil(response)
        switch response.statusCode {
        case 200 where !failed && server.isPicture(request.data):
            return KeptTile(data: request.data, freshUntil: freshUntil, etag: etag, lastModified: lastModified)
        case 304:
            return request.kept.map {
                KeptTile(data: $0.data, freshUntil: freshUntil, etag: etag ?? $0.etag, lastModified: lastModified ?? $0.lastModified)
            }
        case 404: return KeptTile(data: nil, freshUntil: freshUntil, etag: nil, lastModified: nil)
        default: return nil
        }
    }

    /// NETW-5
    private static func freshUntil(_ response: HTTPURLResponse) -> Date {
        if let maxAge = response.value(forHTTPHeaderField: "Cache-Control")?.lowercased().firstMatch(of: /\bmax-age="?(\d+)/) {
            let age = response.value(forHTTPHeaderField: "Age").flatMap { TimeInterval($0) } ?? 0
            return Date(timeIntervalSinceNow: TimeInterval(maxAge.1)! - age)
        }
        guard let expires = response.value(forHTTPHeaderField: "Expires") else { return Date(timeIntervalSinceNow: defaultFresh) }
        // What is no date, such as 0, is in the past (RFC 9111).
        return date(expires) ?? .now
    }

    /// NETW-9
    private func obeyPause(_ response: HTTPURLResponse) {
        guard response.statusCode == 429 || response.statusCode == 503 else { return }
        let asked = response.value(forHTTPHeaderField: "Retry-After").flatMap(Self.duration)
        guard let pause = asked ?? (response.statusCode == 429 ? Self.defaultPause : nil) else { return }
        pausedUntil = max(pausedUntil, .now + pause)
    }

    /// `Retry-After` in seconds or as a date (RFC 9110).
    private static func duration(retryAfter: String) -> Duration? {
        if let seconds = Int(retryAfter), seconds >= 0 { return .seconds(seconds) }
        return date(retryAfter).map { .seconds($0.timeIntervalSinceNow) }
    }

    /// A date in a header (RFC 9110).
    private static func date(_ value: String) -> Date? {
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.timeZone = TimeZone(secondsFromGMT: 0)
        format.dateFormat = "EEE, dd MMM yyyy HH:mm:ss 'GMT'"
        return format.date(from: value)
    }
}

extension Gate: URLSessionDataDelegate {
    /// The server shows its certificate.
    nonisolated func urlSession(
        _ session: URLSession, task: URLSessionTask, didReceive challenge: URLAuthenticationChallenge,
        completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
    ) {
        MainActor.assumeIsolated { heardAt = .now }
        completionHandler(.performDefaultHandling, nil)
    }

    nonisolated func urlSession(
        _ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse,
        completionHandler: @escaping (URLSession.ResponseDisposition) -> Void
    ) {
        MainActor.assumeIsolated { heard(dataTask.taskIdentifier, response as! HTTPURLResponse) }
        completionHandler(.allow)
    }

    nonisolated func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        MainActor.assumeIsolated { heard(dataTask.taskIdentifier, data) }
    }

    nonisolated func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: (any Error)?) {
        MainActor.assumeIsolated {
            completed(task.taskIdentifier, task.response as? HTTPURLResponse, failed: error != nil)
        }
    }

    /// The app talks to the servers of SRC-1 only, wherever they may point (NETW-1).
    nonisolated func urlSession(
        _ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
        newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void
    ) {
        completionHandler(nil)
    }
}
