// Requests over URLSession (design D5.7). No cache, no cookies; the timeouts are backstops for those
// of the app's scheduler (NETW-6).
import Foundation
import SunshinePlatform

public final class DeviceHttp: HttpEngine {
  private let answers = HttpAnswers()
  private let session: URLSession

  public init() {
    let configuration = URLSessionConfiguration.ephemeral
    configuration.urlCache = nil
    configuration.httpCookieStorage = nil
    configuration.httpShouldSetCookies = false
    configuration.httpCookieAcceptPolicy = .never
    configuration.urlCredentialStorage = nil
    configuration.requestCachePolicy = .reloadIgnoringLocalAndRemoteCacheData
    configuration.waitsForConnectivity = false
    configuration.timeoutIntervalForRequest = 60
    configuration.timeoutIntervalForResource = 120
    // NETW-4's 20 and 2 to one server: a request that the scheduler has started must not wait in the
    // session, where its timeouts would run.
    configuration.httpMaximumConnectionsPerHost = 22
    session = URLSession(configuration: configuration, delegate: answers, delegateQueue: nil)
  }

  deinit { session.invalidateAndCancel() }

  public func start(_ r: HttpRequest, _ events: @escaping @MainActor (HttpEvent) -> Void) -> Cancel {
    guard let url = URL(string: r.url), let server = HttpAnswers.server(of: url) else {
      let isCancelled = Guarded(false)
      onMain { if !isCancelled.with({ $0 }) { events(.failed(.network)) } }
      return Cancel { isCancelled.with { $0 = true } }
    }
    var request = URLRequest(url: url)
    for (name, value) in r.headers { request.setValue(value, forHTTPHeaderField: name) }
    let task = session.dataTask(with: request)
    let isCancelled = Guarded(false)
    answers.expect(task.taskIdentifier, from: server) { event in
      onMain { if !isCancelled.with({ $0 }) { events(event) } }
    }
    task.resume()
    return Cancel {
      isCancelled.with { $0 = true }
      task.cancel()
    }
  }
}
