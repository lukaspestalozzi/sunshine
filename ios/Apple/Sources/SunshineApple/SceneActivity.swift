// The activity that carries the saved state of the scene.
import Foundation

public enum SceneActivity {
  /// Also in the `Info.plist` (ios/project.yml).
  public static let type = "com.sunshine.app.state"
  private static let key = "state"

  public static func make(_ data: Data) -> NSUserActivity {
    let activity = NSUserActivity(activityType: type)
    activity.addUserInfoEntries(from: [key: data])
    return activity
  }

  public static func data(of activity: NSUserActivity?) -> Data? {
    guard let activity, activity.activityType == type else { return nil }
    return activity.userInfo?[key] as? Data
  }
}
