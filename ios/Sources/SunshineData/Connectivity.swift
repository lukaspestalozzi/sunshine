// Whether the device is online, for every part of the app (STATE-2, decision I7).
import SunshinePlatform

/// What the end of a request says of the internet.
enum NetworkSign {
  /// A server answered, whatever it said.
  case answer
  /// It failed without a word from its server.
  case silence
  /// The system had no connection for it.
  case noConnection
}

/// Online while the system has a usable path, and nothing says that no internet is behind it. iOS does
/// not tell a network without internet from another one, so the app's own requests do: it counts as
/// offline when requests to two servers have failed without a word from them and no server has answered
/// since the first of them. One silent server may be down itself; its failures are told where they
/// matter. From then on, every 4 s, one map tile in view is asked for; the first answer of any server
/// says that the internet is back. So nothing is sent only to see, and no server gets a request while
/// none can be reached.
@MainActor public final class Connectivity: Service {
  private let platform: Platform
  private let changes = Observers<Bool>()
  private var last: Bool
  /// The servers that were silent since one answered last.
  private var silent: Set<String> = []
  private var lacksInternet = false
  private var check: Cancel?
  private var isInFront = true
  /// Asks a server for one thing that the app needs anyway; false: it needs nothing.
  var onCheck: (@MainActor () -> Bool)?

  /// The return of the network shows within 5 s (STATE-2).
  static let checkMs: Int64 = 4000

  public init(platform: Platform) {
    self.platform = platform
    last = platform.connectivity.isOnline
    platform.connectivity.onChange { [weak self] _ in self?.pathChanged() }
  }

  public var isOnline: Bool { platform.connectivity.isOnline && !lacksInternet }

  /// Calls `f` with the new state at every change, in the order in which the listeners were added.
  public func onChange(_ f: @escaping @MainActor (Bool) -> Void) { changes.add(f) }

  /// How a request to a server went.
  func heard(_ sign: NetworkSign, from server: String) {
    switch sign {
    case .answer:
      silent = []
      assume(internet: true)
    case .silence:
      silent.insert(server)
      if silent.count > 1 { assume(internet: false) }
    case .noConnection: assume(internet: false)
    }
  }

  /// In the background the map needs nothing.
  public func enteredBackground() {
    isInFront = false
    endCheck()
  }

  public func enteredForeground() {
    isInFront = true
    if lacksInternet { checkNow() }
  }

  public func shutDown() {
    endCheck()
    onCheck = nil
    changes.removeAll()
  }

  /// Another path: what was known of the internet was of the one before.
  private func pathChanged() {
    silent = []
    lacksInternet = false
    endCheck()
    tell()
  }

  private func assume(internet: Bool) {
    guard lacksInternet == internet else { return }
    lacksInternet = !internet
    if internet { endCheck() } else { checkLater() }
    tell()
  }

  /// The system reports a change of its paths also where the answer stays the same.
  private func tell() {
    guard isOnline != last else { return }
    last = isOnline
    changes.tell(isOnline)
  }

  private func checkLater() {
    endCheck()
    guard isInFront else { return }
    check = platform.clock.after(Self.checkMs, "internet check") { [weak self] in self?.checkNow() }
  }

  /// Where nothing is needed, nothing says any more that the internet is missing.
  private func checkNow() {
    checkLater()
    if platform.connectivity.isOnline, onCheck?() != true { assume(internet: true) }
  }

  private func endCheck() {
    check?.cancel()
    check = nil
  }
}
