// Whether the device is online, for every part of the app (STATE-2, decision I7).
import SunshineCore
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

/// What came of the wish to ask a server for something (`Connectivity.onCheck`).
public enum Asked: Sendable {
  case sent
  /// What the app needs of the server is all on its way already.
  case underway
  case needsNothing
}

/// Online while the system has a usable path, and nothing says that no internet is behind it. iOS does
/// not tell a network without internet from another one, so the app's own requests do: it counts as
/// offline when requests to two servers have failed without a word from them and no server has answered
/// since the first of them. One silent server may be down itself; its failures are told where they
/// matter. From then on, every 4 s, one server is asked for one thing that waits for it: a map tile in view,
/// an elevation tile, the text of the search (`onCheck`). The servers take turns, first the one whose
/// failure came last: it worked a moment ago. The first answer of any server says that the internet is
/// back, so one that is down does not keep the app offline while another works. And nothing is sent only
/// to see.
///
/// The 4 s do not grow, as the waits of a tile do (NETW-8): the return has to show within 5 s
/// (STATE-2), however long the internet was missing. Each check asks for the tile that was asked for
/// longest ago, so a single tile waits longer the more of them are needed. Nothing is asked for without a
/// path, in the background, or while nothing on the screen waits for the internet (`isAwaited`).
@MainActor public final class Connectivity: Service {
  private let platform: Platform
  private let changes = Observers<Bool>()
  private var last: Bool
  /// The servers that were silent since one answered last.
  private var silent: Set<String> = []
  private var lacksInternet = false
  private var check: Cancel?
  private var isInFront = true
  private struct Asker {
    let server: String?
    let ask: @MainActor () -> Asked
  }
  /// The next one to be asked first.
  private var askers: [Asker] = []

  private var checkedAt: Instant?
  /// Whether the screen or a download waits for the internet. `needChanged` follows each change of it.
  public var isAwaited: @MainActor () -> Bool = { true }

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

  /// While the internet seems to be missing, calls `ask` when it is the turn of this class's server: it sends
  /// one request for something that the app needs anyway.
  public func onCheck(_ c: RequestClass, _ ask: @escaping @MainActor () -> Asked) {
    askers.append(Asker(server: Source.host(of: c), ask: ask))
  }

  /// How a request to a server went.
  func heard(_ sign: NetworkSign, from server: String) {
    // Without a path a failure says nothing of the internet, and the next path begins anew.
    guard sign == .answer || platform.connectivity.isOnline else { return }
    switch sign {
    case .answer:
      silent = []
      assume(internet: true)
    case .silence:
      silent.insert(server)
      if silent.count > 1 { lost(by: server) }
    case .noConnection: lost(by: server)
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

  /// What `isAwaited` says may have changed: the checks end, or go on with the time that had passed.
  public func needChanged() {
    guard isAwaited() else { return endCheck() }
    if lacksInternet, check == nil { checkLater() }
  }

  public func shutDown() {
    endCheck()
    askers = []
    changes.removeAll()
  }

  /// Another path: what was known of the internet was of the one before.
  private func pathChanged() {
    silent = []
    lacksInternet = false
    endCheck()
    tell()
  }

  private func lost(by server: String) {
    if !lacksInternet, let place = askers.firstIndex(where: { $0.server == server }) {
      askers.insert(askers.remove(at: place), at: 0)
    }
    assume(internet: false)
  }

  private func assume(internet: Bool) {
    guard lacksInternet == internet else { return }
    lacksInternet = !internet
    checkedAt = platform.clock.now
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
    guard isInFront, isAwaited() else { return }
    let passed = checkedAt.map { platform.clock.now - $0 } ?? 0
    let wait = (0...Self.checkMs).contains(passed) ? Self.checkMs - passed : 0
    check = platform.clock.after(wait, "internet check") { [weak self] in self?.checkNow() }
  }

  /// Where nothing is needed, nothing says any more that the internet is missing.
  private func checkNow() {
    guard isAwaited() else { return endCheck() }
    checkedAt = platform.clock.now
    checkLater()
    guard platform.connectivity.isOnline else { return }
    var isUnderway = false
    for (place, asker) in askers.enumerated() {
      switch asker.ask() {
      case .sent: return askers.append(askers.remove(at: place))
      case .underway: isUnderway = true
      case .needsNothing: break
      }
    }
    if !isUnderway { assume(internet: true) }
  }

  private func endCheck() {
    check?.cancel()
    check = nil
  }
}
