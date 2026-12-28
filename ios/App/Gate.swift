import Foundation

/// What a server has said. Only with the status 200 it has all of its body.
struct Answer {
    let response: HTTPURLResponse
    let body: Data
}

struct Limits {
    /// NETW-4
    let inProgress: Int
    /// NETW-6: a request fails when no data has arrived for this long, or, where its answer must be complete by then, so long
    /// after its start.
    let timeout: Duration
    var mustBeComplete = false
}

/// Sends every request to one server and keeps its limits (AD-4, NETW-1 to NETW-9). The website has the same gate in
/// `app/src/platform/gate.ts`, and Android has it in `Gate.kt`.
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
        fileprivate var message: URLRequest!
        /// Who asked may hold the request in here, so it is given up with the last use.
        fileprivate var answered: ((Answer?) -> Void)?
        /// Whether nobody needs its answer any more.
        private(set) var isDropped = false
        fileprivate var task: URLSessionDataTask?
        fileprivate var data = Data()
        fileprivate var watch: Task<Void, Never>?

        init(at gate: Gate) {
            self.gate = gate
        }

        /// Sends it as soon as the limits allow it. `answered` gets what the server says, or nothing for a failure, unless the
        /// request is dropped.
        func send(_ message: URLRequest, answered: @escaping (Answer?) -> Void) {
            self.message = message
            self.answered = answered
            gate.waiting.append(self)
            gate.pump()
        }

        /// Drops it when it is no longer needed. One that still waits is never sent.
        func drop() {
            isDropped = true
            answered = nil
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
        // The app keeps what it needs itself.
        configuration.urlCache = nil
        return URLSession(configuration: configuration, delegate: self, delegateQueue: .main)
    }()

    init(userAgent: String, limits: Limits) {
        self.userAgent = userAgent
        self.limits = limits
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
            let task = session.dataTask(with: request.message)
            request.task = task
            inProgress[task.taskIdentifier] = request
            watch(request)
            task.resume()
        }
    }

    /// Fails the request when its time is over, or when it gets no connection. The phone doesn't say when a request has one.
    /// But a new connection starts with the server's certificate, and an old one is known from the answers before.
    private func watch(_ request: Request) {
        request.watch?.cancel()
        request.watch = Task {
            try? await Task.sleep(for: Self.connecting)
            if let heardAt, heardAt + Self.connectionKept + Self.connecting > .now {
                try? await Task.sleep(for: limits.timeout - Self.connecting)
            }
            if !Task.isCancelled { request.task?.cancel() }
        }
    }

    @discardableResult
    private func end(_ id: Int) -> Request? {
        guard let request = inProgress.removeValue(forKey: id) else { return nil }
        request.watch?.cancel()
        pump()
        return request
    }

    private func heard(_ id: Int, _ response: HTTPURLResponse) {
        heardAt = .now
        obeyPause(response)
        if let request = inProgress[id], !limits.mustBeComplete { watch(request) }
    }

    private func heard(_ id: Int, _ data: Data) {
        heardAt = .now
        guard let request = inProgress[id] else { return }
        request.data.append(data)
        if !limits.mustBeComplete { watch(request) }
    }

    private func completed(_ id: Int, _ response: HTTPURLResponse?, failed: Bool) {
        guard let request = end(id) else { return }
        let answered = request.answered
        request.answered = nil
        answered?(response.flatMap { failed && $0.statusCode == 200 ? nil : Answer(response: $0, body: request.data) })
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
    static func date(_ value: String) -> Date? {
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
