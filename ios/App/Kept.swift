import Foundation

/// The texts that the app finds again at its next start. The iPhone's backup includes them, and no tile (PRIVACY-3).
enum Kept: String, CaseIterable {
    /// The page's own (`app/src/platform/shell.ts`).
    case state, settings
    /// `Browsed tiles limit` in MiB. The app needs it before the page can say it again.
    case tilesLimit
    /// The session that went to the background and hasn't come back (`SceneDelegate`).
    case left

    var text: String? {
        get { UserDefaults.standard.string(forKey: rawValue) }
        nonmutating set { UserDefaults.standard.set(newValue, forKey: rawValue) }
    }

    /// How much each server's tiles may take, 512 MiB at first (CFG-1).
    static var tilesLimitBytes: Int64 { (tilesLimit.text.flatMap { Int64($0) } ?? 512) << 20 }

    /// The text as JavaScript. A text in JSON is one there, too.
    var script: String {
        text.map { String(decoding: try! JSONEncoder().encode($0), as: UTF8.self) } ?? "null"
    }
}
