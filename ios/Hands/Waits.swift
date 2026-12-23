// XCTest waits before and after each touch until the app rests and its animations have ended. Now and then,
// once in about a thousand touches, it misses the end of an animation; from then on each of these waits takes
// its whole 60 s for as long as that process lives (rounds 9 and 12). Here XCTest waits in vain once: after
// that it no longer waits for that process. Nothing is lost, because the driver asks for a touch only when the
// app itself has said that it is idle (STEPS.md 5.5). Trust-critical (QA-8).
//
// XCTest has no public way to say so. The method that waits is its own, and Hands is no part of the app.
import ObjectiveC
import XCTest

enum Waits {
  /// A wait of so many s was in vain.
  private static let vain = 50.0
  private static let name = NSSelectorFromString("waitForQuiescenceIncludingAnimationsIdle:isPreEvent:")
  private typealias Wait = @convention(c) (NSObject, Selector, ObjCBool, ObjCBool) -> Void

  /// False: this XCTest waits in another way, and is left as it is.
  static func endAfterOneInVain() -> Bool {
    guard let type = NSClassFromString("XCUIApplicationProcess"), let method = class_getInstanceMethod(type, name),
      class_getInstanceMethod(type, NSSelectorFromString("processID")) != nil
    else { return false }
    let wait = unsafeBitCast(method_getImplementation(method), to: Wait.self)
    // The processes that XCTest waited for in vain.
    var lost: Set<Int> = []
    // XCTest calls it on the main thread, as it does all that Hands asks for.
    let own: @convention(block) (NSObject, ObjCBool, ObjCBool) -> Void = { process, animations, isBefore in
      let id = (process.value(forKey: "processID") as? NSNumber)?.intValue ?? 0
      if lost.contains(id) { return }
      let start = Date()
      wait(process, name, animations, isBefore)
      if Date().timeIntervalSince(start) > vain {
        lost.insert(id)
        print("HANDS no longer waits for the process \(id): XCTest has missed the end of an animation")
      }
    }
    method_setImplementation(method, imp_implementationWithBlock(own))
    return true
  }
}
