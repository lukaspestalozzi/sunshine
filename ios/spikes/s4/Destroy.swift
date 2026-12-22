import UIKit

/// Asks the system to forget the scene with its state, and answers what it said within 1 s.
@MainActor func destroy(_ session: UISceneSession, _ reply: @escaping AppLink.Reply) {
  var refusal = ""
  UIApplication.shared.requestSceneSessionDestruction(session, options: nil) { error in
    refusal = "\(error)"
  }
  DispatchQueue.main.asyncAfter(deadline: .now() + 1) { reply(["refusal": refusal]) }
}
