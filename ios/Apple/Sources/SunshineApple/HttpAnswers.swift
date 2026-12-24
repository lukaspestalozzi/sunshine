// What comes back for the requests of `DeviceHttp`: the session's delegate, which gathers the bodies
// and tells each request's receiver what happens, in order. The session calls it on one queue.
import Foundation
import SunshinePlatform

/// The session does not say that a request got a connection. What it says of one is the server's
/// certificate, once per new connection. So a request counts as connected (NETW-6) as soon as the app
/// has a connection to its server: at the certificate or the answer of any request to it, and at once
/// while the session still has one from before (`KeptConnections`).
final class HttpAnswers: NSObject, URLSessionDataDelegate, Sendable {
  private struct Request: Sendable {
    var server: String
    var tell: @Sendable (HttpEvent) -> Void
    /// By `elapsed`.
    var start: Double
    var isConnected = false
    var isAnswered = false
    var body = Data()
  }
  private struct State: Sendable {
    var requests: [Int: Request] = [:]
    var connections = KeptConnections()
  }

  /// The server that an address names, with its scheme and port; nil when it names none.
  static func server(of url: URL?) -> String? {
    guard let url, let scheme = url.scheme, let host = url.host() else { return nil }
    return "\(scheme)://\(host):\(url.port.map(String.init) ?? "")"
  }

  private let state = Guarded(State())
  private let elapsed = continuousStopwatch()

  func expect(_ task: Int, from server: String, _ tell: @escaping @Sendable (HttpEvent) -> Void) {
    let now = elapsed()
    let event = state.with { state -> HttpEvent? in
      let event = state.connections.event(for: server, at: now)
      state.requests[task] = Request(server: server, tell: tell, start: now, isConnected: event == .connected)
      return event
    }
    if let event { tell(event) }
  }

  /// The server of a request has been heard of: tells every request to it that is not connected yet.
  private func heard(_ task: Int) {
    let now = elapsed()
    let tells = state.with { state -> [@Sendable (HttpEvent) -> Void] in
      guard let server = state.requests[task]?.server else { return [] }
      state.connections.heard(server, at: now)
      var tells: [@Sendable (HttpEvent) -> Void] = []
      for (id, request) in state.requests where request.server == server && !request.isConnected {
        state.requests[id]?.isConnected = true
        tells.append(request.tell)
      }
      return tells
    }
    for tell in tells { tell(.connected) }
  }

  func urlSession(
    _ session: URLSession, task: URLSessionTask, didReceive challenge: URLAuthenticationChallenge,
    completionHandler: @escaping @Sendable (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
  ) {
    if challenge.protectionSpace.authenticationMethod == NSURLAuthenticationMethodServerTrust {
      heard(task.taskIdentifier)
    }
    completionHandler(.performDefaultHandling, nil)
  }

  /// A redirect is followed on the same server only: the app asks no other one (NETW-1). Else it is the
  /// answer, an error status like any other (NETW-6).
  func urlSession(
    _ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
    newRequest request: URLRequest, completionHandler: @escaping @Sendable (URLRequest?) -> Void
  ) {
    let isSameServer = Self.server(of: request.url) == Self.server(of: task.originalRequest?.url)
    completionHandler(isSameServer ? request : nil)
  }

  func urlSession(
    _ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse,
    completionHandler: @escaping @Sendable (URLSession.ResponseDisposition) -> Void
  ) {
    let id = dataTask.taskIdentifier
    heard(id)
    state.with { $0.requests[id]?.isAnswered = true }
    if let response = response as? HTTPURLResponse, let tell = state.with({ $0.requests[id]?.tell }) {
      var headers: [String: String] = [:]
      for (name, value) in response.allHeaderFields { headers["\(name)"] = "\(value)" }
      tell(.headers(status: response.statusCode, headers))
    }
    completionHandler(.allow)
  }

  func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
    let id = dataTask.taskIdentifier
    let now = elapsed()
    let answer = state.with { state -> (tell: @Sendable (HttpEvent) -> Void, bytes: Int)? in
      guard let server = state.requests[id]?.server, let tell = state.requests[id]?.tell else { return nil }
      state.connections.heard(server, at: now)
      state.requests[id]?.body.append(data)
      return (tell, state.requests[id]?.body.count ?? 0)
    }
    if let answer { answer.tell(.progress(bytes: answer.bytes)) }
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: (any Error)?) {
    let id = task.taskIdentifier
    let hasFailed = error != nil
    let isGivenUp = (error as? URLError)?.code == .cancelled
    let now = elapsed()
    let request = state.with { state -> Request? in
      guard let request = state.requests.removeValue(forKey: id) else { return nil }
      if hasFailed, !request.isAnswered {
        state.connections.endedInSilence(request.server, isGivenUp: isGivenUp, after: now - request.start)
      } else if hasFailed, !isGivenUp {
        state.connections.broke(request.server)
      }
      return request
    }
    guard let request else { return }
    if let error {
      request.tell(.failed(Self.failure(error)))
    } else {
      request.tell(task.response is HTTPURLResponse ? .done(request.body) : .failed(.network))
    }
  }

  private static func failure(_ error: any Error) -> HttpFailure {
    guard let error = error as? URLError else { return .network }
    switch error.code {
    case .notConnectedToInternet, .dataNotAllowed, .internationalRoamingOff: return .offline
    case .timedOut: return .timeout
    default: return .network
    }
  }
}
