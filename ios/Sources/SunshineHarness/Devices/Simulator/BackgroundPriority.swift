import Foundation

/// A simulator's app is a process of the Mac. iOS gives it the lowest priority of all once it is in the
/// background, and on a busy Mac it then got no time at all for up to 29 s: it answered nothing, and iOS
/// ended it when its time in the background was over (rounds 10 and 11). A scenario tests what the app
/// does there, not how a busy Mac shares its time, so the driver gives it the priority back that iOS uses
/// for an app out of sight. On an iPhone nothing of this applies. Trust-critical (QA-8).
struct BackgroundPriority: Sendable {
  /// From XNU's `sys/resource_private.h`: a process's role, and two of the roles.
  static let role: Int32 = 6
  static let outOfSight: Int32 = 3
  static let lowest: Int32 = 6

  /// The role that a process has; nil: the system does not say it.
  var read: @Sendable (Int32) -> Int32? = { process in
    #if os(macOS)
      errno = 0
      let role = getpriority(Self.role, id_t(process))
      return errno == 0 ? role : nil
    #else
      return nil
    #endif
  }
  /// 0, or the system's error.
  var write: @Sendable (Int32, Int32) -> Int32 = { process, role in
    #if os(macOS)
      return setpriority(Self.role, id_t(process), role) == 0 ? 0 : errno
    #else
      return 0
    #endif
  }
  var everyMs = 250

  /// Until it is cancelled: iOS sets the role about 2 s after the app has left the front, and may again.
  func keep(_ process: Int32) async {
    var raises = 0
    while !Task.isCancelled {
      if read(process) == Self.lowest {
        let error = write(process, Self.outOfSight)
        raises += 1
        if raises == 1 || error != 0 {
          print(
            "note  the app in the background had the lowest priority; given back: \(error == 0 ? "yes" : "error \(error)")"
          )
        }
        if error != 0 { return }
      }
      try? await Task.sleep(for: .milliseconds(everyMs))
    }
  }
}
