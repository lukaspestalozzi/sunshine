import Foundation

enum TileAnswer {
    case tile(Data)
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

/// Sends every request to a server and keeps its limits (AD-4, NETW-1 to NETW-9). The website has
/// the same gate in `app/src/platform/gate.ts`, and Android in `Gate.kt`.
@MainActor
final class Gate: NSObject {
    /// NETW-6: a request fails when it has no connection after this long.
    private static let connecting = Duration.seconds(10)
    /// So long after the server's last word the phone still has a connection to it.
    private static let connectionKept = Duration.seconds(30)
    /// NETW-9: the pause after a 429 without `Retry-After`.
    private static let defaultPause = Duration.seconds(5)

    @MainActor
    final class Request {
        private unowned let gate: Gate
        fileprivate let url: URL
        fileprivate let answer: (TileAnswer) -> Void
        fileprivate var task: URLSessionDataTask?
        fileprivate var data = Data()
        fileprivate var silence: Task<Void, Never>?

        fileprivate init(gate: Gate, url: URL, answer: @escaping (TileAnswer) -> Void) {
            self.gate = gate
            self.url = url
            self.answer = answer
        }

        /// Drops the request when it is no longer needed. One that still waits is never sent.
        func drop() {
            gate.waiting.removeAll { $0 === self }
            if let task {
                task.cancel()
                gate.end(task.taskIdentifier)
            }
        }
    }

    private let userAgent: String
    private let limits: Limits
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
        return URLSession(configuration: configuration, delegate: self, delegateQueue: .main)
    }()

    init(userAgent: String, limits: Limits) {
        self.userAgent = userAgent
        self.limits = limits
    }

    /// Gets a tile as soon as the limits allow it. `answer` is called once, unless the request is dropped.
    func get(_ url: URL, answer: @escaping (TileAnswer) -> Void) -> Request {
        let request = Request(gate: self, url: url, answer: answer)
        waiting.append(request)
        pump()
        return request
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
            let task = session.dataTask(with: request.url)
            request.task = task
            inProgress[task.taskIdentifier] = request
            watch(request)
            task.resume()
        }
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
        switch response?.statusCode {
        case 200 where !failed: request.answer(.tile(request.data))
        case 404: request.answer(.notPublished)
        default: request.answer(.unavailable)
        }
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
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.timeZone = TimeZone(secondsFromGMT: 0)
        format.dateFormat = "EEE, dd MMM yyyy HH:mm:ss 'GMT'"
        return format.date(from: retryAfter).map { .seconds($0.timeIntervalSinceNow) }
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
