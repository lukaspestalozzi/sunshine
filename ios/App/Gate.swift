import Foundation

enum TileAnswer {
    case tile(Data)
    /// The server has no such tile: a 404, and nothing else (NETW-6).
    case notPublished
    case unavailable
}

/// Sends every request to a server and keeps its limits (AD-4, NETW-1 to NETW-9). The website has
/// the same gate in `app/src/platform/gate.ts`, and Android in `Gate.kt`.
@MainActor
final class Gate: NSObject {
    /// NETW-4: map tiles in progress.
    private static let inProgressLimit = 20
    /// NETW-6: a request fails when no data has arrived for this long.
    private static let silence = Duration.seconds(10)
    /// NETW-9: the pause after a 429 without `Retry-After`.
    private static let defaultPause = Duration.seconds(5)

    @MainActor
    final class Request {
        fileprivate let url: URL
        fileprivate let answer: (TileAnswer) -> Void
        fileprivate var task: URLSessionDataTask?
        fileprivate var data = Data()
        fileprivate var silence: Task<Void, Never>?

        fileprivate init(url: URL, answer: @escaping (TileAnswer) -> Void) {
            self.url = url
            self.answer = answer
        }
    }

    private let userAgent: String
    private var waiting: [Request] = []
    private var inProgress: [Int: Request] = [:]
    private var pausedUntil = ContinuousClock.now
    private var wakeUp: Task<Void, Never>?

    private lazy var session: URLSession = {
        let configuration = URLSessionConfiguration.default
        configuration.httpAdditionalHeaders = ["User-Agent": userAgent]
        // More than the gate lets through, so that the gate alone sets the limit.
        configuration.httpMaximumConnectionsPerHost = 2 * Self.inProgressLimit
        // Only a backstop: the gate watches the time itself.
        configuration.timeoutIntervalForRequest = 30
        configuration.httpCookieStorage = nil
        return URLSession(configuration: configuration, delegate: self, delegateQueue: .main)
    }()

    init(userAgent: String) {
        self.userAgent = userAgent
    }

    /// Gets a tile as soon as the limits allow it. `answer` is called once, unless the request is dropped.
    func get(_ url: URL, answer: @escaping (TileAnswer) -> Void) -> Request {
        let request = Request(url: url, answer: answer)
        waiting.append(request)
        pump()
        return request
    }

    /// Drops a request that is no longer needed. One that still waits is never sent.
    func drop(_ request: Request) {
        waiting.removeAll { $0 === request }
        if let task = request.task {
            task.cancel()
            end(task.taskIdentifier)
        }
    }

    private func pump() {
        wakeUp?.cancel()
        while !waiting.isEmpty, inProgress.count < Self.inProgressLimit {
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

    /// Fails the request when nothing is heard for too long.
    private func watch(_ request: Request) {
        request.silence?.cancel()
        request.silence = Task {
            try? await Task.sleep(for: Self.silence)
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
        obeyPause(response)
        if let request = inProgress[id] { watch(request) }
    }

    private func heard(_ id: Int, _ data: Data) {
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
