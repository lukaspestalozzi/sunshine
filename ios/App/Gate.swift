import Foundation

/// What a server has said. Only with the status 200 it has all of its body.
struct Answer {
    let response: HTTPURLResponse
    let body: Data
}

/// At most so many requests begin in any time of this length.
struct Rate {
    let count: Int
    let time: Duration
}

struct Limits {
    /// NETW-4
    let inProgress: Int
    /// NETW-6: a request fails when no data has arrived for this long, or, where its answer must be complete by then, so long
    /// after its start.
    let timeout: Duration
    var mustBeComplete = false
    /// NETW-4
    var rate: Rate?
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
    /// STATE-2
    private static let slowed = Duration.seconds(2)
    /// With these, the server has seen nothing of a request.
    private static let withoutConnection: Set<URLError.Code> = [
        .notConnectedToInternet, .cannotFindHost, .dnsLookupFailed, .cannotConnectToHost, .dataNotAllowed, .internationalRoamingOff,
    ]
    /// NETW-4: of a download.
    private static let downloadsInProgress = 2
    /// NETW-4: so far apart, at most 5 of them begin in any second.
    private static let betweenDownloads = Duration.milliseconds(200)

    @MainActor
    final class Request {
        private unowned let gate: Gate
        fileprivate let isOfDownload: Bool
        fileprivate var message: URLRequest!
        /// What it asks for, for `isAskedFor`.
        fileprivate var tile: TileId?
        /// Who asked may hold the request in here, so it is given up with the last use.
        fileprivate var answered: ((Answer?) -> Void)?
        /// Whether nobody needs its answer any more.
        private(set) var isDropped = false
        /// When it was asked for, and when it began.
        fileprivate var askedAt = ContinuousClock.now
        fileprivate var startedAt: ContinuousClock.Instant?
        fileprivate var task: URLSessionDataTask?
        fileprivate var data = Data()
        fileprivate var watch: Task<Void, Never>?
        /// Whether the app was in the background while it was in progress.
        fileprivate var wasInBackground = false
        /// Whether it is sent for the second time.
        fileprivate var isRepeat = false

        init(at gate: Gate, isOfDownload: Bool = false) {
            self.gate = gate
            self.isOfDownload = isOfDownload
        }

        /// Sends it as soon as the limits allow it. `answered` gets what the server says, or nothing for a failure, unless the
        /// request is dropped.
        func send(_ message: URLRequest, for tile: TileId? = nil, answered: @escaping (Answer?) -> Void) {
            self.message = message
            self.tile = tile
            self.answered = answered
            if isOfDownload {
                if .now < gate.pausedUntil {
                    // The server has asked for it since the request was begun.
                    drop()
                    return answered(nil)
                }
                gate.lastDownloadAt = .now
                gate.start(self)
                gate.download()
            } else {
                askedAt = .now
                gate.waiting.append(self)
                gate.pump()
            }
        }

        /// Drops it when it is no longer needed. One that still waits is never sent.
        func drop() {
            isDropped = true
            answered = nil
            gate.waiting.removeAll { $0 === self }
            gate.cutOff.removeAll { $0 === self }
            gate.downloads.removeAll { $0 === self }
            if let task {
                task.cancel()
                gate.end(task.taskIdentifier)
            }
            gate.watchRate()
        }
    }

    private let userAgent: String
    private let limits: Limits
    private var waiting: [Request] = []
    /// Those that failed in the background. They wait for the return of the app.
    private var cutOff: [Request] = []
    private var isInFront = true
    private var inProgress: [Int: Request] = [:]
    /// When the last ones began, for the rate: at most as many as it allows at once.
    private var starts: [ContinuousClock.Instant] = []
    /// Since when the rate has held the waiting requests back. It lets single ones through in between.
    private var heldSince: ContinuousClock.Instant?
    private var slowedWakeUp: Task<Void, Never>?
    /// Whether the rate has held a request back for 2 s that is still needed (STATE-2).
    private(set) var isSlowed = false
    /// Called at every change of that.
    var slowedChanged: () -> Void = {}
    /// Those of a download, from their begin on. They have limits of their own, so that nothing else waits for them.
    private var downloads: [Request] = []
    /// When the last one of them began, and until when the download waits by itself.
    private var lastDownloadAt: ContinuousClock.Instant?
    private var downloadsHeldUntil = ContinuousClock.now
    private var downloadWakeUp: Task<Void, Never>?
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

    /// Whether a request for this tile, that isn't one of a download, waits or is in progress. A server of regions has only one
    /// kind of tile, so the tile's place says enough.
    func isAskedFor(_ tile: TileId) -> Bool {
        waiting.contains { $0.tile == tile } || inProgress.values.contains { $0.tile == tile }
    }

    /// What the downloads do when one may begin a request: it calls `requestOfDownload` and says so, or has none to begin now.
    var beginDownload: [() -> Bool] = []

    /// Lets a download begin as many requests as the limits allow, now and later on (NETW-4).
    func download() {
        downloadWakeUp?.cancel()
        // One that isn't sent yet lets the next one begin when it is.
        while downloads.count < Self.downloadsInProgress, downloads.allSatisfy({ $0.task != nil }) {
            let next = max(pausedUntil, downloadsHeldUntil, lastDownloadAt.map { $0 + Self.betweenDownloads } ?? .now)
            if ContinuousClock.now < next {
                downloadWakeUp = Task {
                    try? await Task.sleep(until: next)
                    if !Task.isCancelled { download() }
                }
                return
            }
            if !beginDownload.contains(where: { $0() }) { return }
        }
    }

    /// A request of a download. It counts for the limits from now on, although it is sent a little later. During a pause it fails.
    func requestOfDownload() -> Request {
        let request = Request(at: self, isOfDownload: true)
        lastDownloadAt = .now
        downloads.append(request)
        return request
    }

    /// Lets no download begin a request for so long from now, of no kind of tile: a server in trouble is left alone (NETW-8).
    func holdDownloads(for pause: Duration) {
        downloadsHeldUntil = .now + pause
    }

    /// iOS ends the connections of an app that it suspends. What needed them is sent once more when the app is back, whether the
    /// app hears of their end before its return or after it.
    func comeToFront() {
        isInFront = true
        waiting += cutOff
        cutOff = []
        pump()
    }

    /// The requests of a download aren't sent again by the gate: the download asks for what it still needs (`Loader`).
    func goToBackground() {
        isInFront = false
        for request in inProgress.values where !request.isOfDownload { request.wasInBackground = true }
    }

    private func pump() {
        sendWaiting()
        watchRate()
    }

    private func sendWaiting() {
        wakeUp?.cancel()
        while !waiting.isEmpty, inProgress.values.count(where: { !$0.isOfDownload }) < limits.inProgress {
            let next = max(pausedUntil, heldUntil ?? pausedUntil)
            if ContinuousClock.now < next {
                wakeUp = Task {
                    try? await Task.sleep(until: next)
                    if !Task.isCancelled { pump() }
                }
                return
            }
            let request = waiting.removeFirst()
            if let rate = limits.rate {
                let now = ContinuousClock.now
                request.startedAt = now
                starts = starts.suffix(rate.count - 1) + [now]
            }
            start(request)
        }
    }

    private func watchRate() {
        slowedWakeUp?.cancel()
        let now = ContinuousClock.now
        var isHeld = false
        if let first = waiting.first, let heldUntil, heldUntil > now {
            let since = heldSince ?? now
            heldSince = since
            // The first request has waited the longest.
            let from = max(first.askedAt, since) + Self.slowed
            isHeld = from <= now
            if !isHeld {
                slowedWakeUp = Task {
                    try? await Task.sleep(until: from)
                    if !Task.isCancelled { watchRate() }
                }
            }
        } else {
            heldSince = nil
        }
        if isHeld == isSlowed { return }
        isSlowed = isHeld
        slowedChanged()
    }

    /// Until when the rate allows no further request. Nothing as long as it isn't used up.
    private var heldUntil: ContinuousClock.Instant? {
        guard let rate = limits.rate, starts.count == rate.count else { return nil }
        return starts[0] + rate.time
    }

    private func start(_ request: Request) {
        let task = session.dataTask(with: request.message)
        request.task = task
        request.wasInBackground = !isInFront && !request.isOfDownload
        inProgress[task.taskIdentifier] = request
        watch(request)
        task.resume()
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
        downloads.removeAll { $0 === request }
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

    private func completed(_ id: Int, _ response: HTTPURLResponse?, _ error: (any Error)?) {
        if let code = (error as? URLError)?.code, Self.withoutConnection.contains(code) {
            // Else the repeats without a network would use up the rate for the time after its return.
            starts.removeAll { $0 == inProgress[id]?.startedAt }
        }
        guard let request = end(id) else { return }
        let answer = response.flatMap { error != nil && $0.statusCode == 200 ? nil : Answer(response: $0, body: request.data) }
        if answer == nil, request.wasInBackground, !request.isRepeat { return sendAgain(request) }
        let answered = request.answered
        request.answered = nil
        answered?(answer)
    }

    private func sendAgain(_ request: Request) {
        request.isRepeat = true
        request.data = Data()
        if isInFront {
            waiting.append(request)
            pump()
        } else {
            cutOff.append(request)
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
            completed(task.taskIdentifier, task.response as? HTTPURLResponse, error)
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
