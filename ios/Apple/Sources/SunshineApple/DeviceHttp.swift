// Requests over URLSession, and whether the device is online (design D5.7). No cache, no cookies; the
// timeouts are backstops for those of the app's scheduler (NETW-6).
import Foundation
import Network
import SunshinePlatform
import Synchronization

final class DeviceHttp: HttpEngine {
  private let answers = Answers()
  private let session: URLSession

  init() {
    let configuration = URLSessionConfiguration.ephemeral
    configuration.urlCache = nil
    configuration.httpCookieStorage = nil
    configuration.httpShouldSetCookies = false
    configuration.requestCachePolicy = .reloadIgnoringLocalAndRemoteCacheData
    configuration.waitsForConnectivity = false
    configuration.timeoutIntervalForRequest = 60
    configuration.timeoutIntervalForResource = 120
    session = URLSession(configuration: configuration, delegate: answers, delegateQueue: nil)
  }

  func start(_ r: HttpRequest, _ events: @escaping @MainActor (HttpEvent) -> Void) -> Cancel {
    guard let url = URL(string: r.url) else {
      onMain { events(.failed(.network)) }
      return .ended()
    }
    var request = URLRequest(url: url)
    for (name, value) in r.headers { request.setValue(value, forHTTPHeaderField: name) }
    let task = session.dataTask(with: request)
    let isCancelled = Guarded(false)
    answers.expect(task.taskIdentifier) { event in
      onMain { if !isCancelled.with({ $0 }) { events(event) } }
    }
    task.resume()
    return Cancel {
      isCancelled.with { $0 = true }
      task.cancel()
    }
  }
}

/// Gathers the bodies and tells each request's receiver what happens, in order: the session calls it
/// on one queue.
private final class Answers: NSObject, URLSessionDataDelegate, Sendable {
  private struct Open: Sendable {
    var tell: @Sendable (HttpEvent) -> Void
    var body = Data()
    var hasHeaders = false
  }
  private let requests = Mutex<[Int: Open]>([:])

  func expect(_ task: Int, _ tell: @escaping @Sendable (HttpEvent) -> Void) {
    requests.withLock { $0[task] = Open(tell: tell) }
  }

  func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
    let id = dataTask.taskIdentifier
    let answer = requests.withLock { requests -> Open? in
      requests[id]?.body.append(data)
      defer { requests[id]?.hasHeaders = true }
      return requests[id]
    }
    guard let answer else { return }
    if !answer.hasHeaders { Self.tellHeaders(of: dataTask, answer.tell) }
    answer.tell(.progress(bytes: answer.body.count))
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: (any Error)?) {
    let id = task.taskIdentifier
    guard let answer = requests.withLock({ $0.removeValue(forKey: id) }) else { return }
    if let error { return answer.tell(.failed(Self.failure(error))) }
    if !answer.hasHeaders { Self.tellHeaders(of: task, answer.tell) }
    answer.tell(.done(answer.body))
  }

  private static func tellHeaders(of task: URLSessionTask, _ tell: @Sendable (HttpEvent) -> Void) {
    guard let response = task.response as? HTTPURLResponse else { return }
    var headers: [String: String] = [:]
    for (name, value) in response.allHeaderFields { headers["\(name)"] = "\(value)" }
    tell(.connected)
    tell(.headers(status: response.statusCode, headers))
  }

  private static func failure(_ error: any Error) -> HttpFailure {
    guard let code = (error as? URLError)?.code else { return .network }
    switch code {
    case .notConnectedToInternet, .dataNotAllowed: return .offline
    case .timedOut: return .timeout
    default: return .network
    }
  }
}

/// Online while the system has a usable path (decision I7).
final class DeviceConnectivity: ConnectivitySource {
  private struct State: Sendable {
    var isOnline = true
    var tell: (@MainActor (Bool) -> Void)?
  }
  private let state = Guarded(State())
  /// Read by its own queue alone after `start`.
  nonisolated(unsafe) private let monitor = NWPathMonitor()

  init() {
    let state = state
    monitor.pathUpdateHandler = { path in
      let isOnline = path.status == .satisfied
      let tell = state.with { state -> (@MainActor (Bool) -> Void)? in
        defer { state.isOnline = isOnline }
        return state.isOnline == isOnline ? nil : state.tell
      }
      if let tell { onMain { tell(isOnline) } }
    }
    monitor.start(queue: DispatchQueue(label: "sunshine.connectivity"))
  }

  var isOnline: Bool { state.with { $0.isOnline } }
  func onChange(_ f: @escaping @MainActor (Bool) -> Void) { state.with { $0.tell = f } }
}
