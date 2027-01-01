import Foundation

/// The texts that the app finds again at its next start.
enum Kept: String, CaseIterable {
    /// The page's own (`app/src/platform/shell.ts`). The last view in the state can be the user's position.
    case state, settings
    /// `Browsed tiles limit` in MiB. The app needs it before the page can say it again.
    case tilesLimit
    /// The session that went to the background and hasn't come back (`SceneDelegate`).
    case left

    /// The iPhone's backup includes everything but the state (PRIVACY-3).
    var text: String? {
        get { self == .state ? try? String(contentsOf: Self.stateFile, encoding: .utf8) : UserDefaults.standard.string(forKey: rawValue) }
        nonmutating set {
            guard self == .state else { return UserDefaults.standard.set(newValue, forKey: rawValue) }
            // What a full phone can't take isn't kept.
            if let newValue {
                try? Self.stateFile.deletingLastPathComponent().makeFolderOutsideBackups()
                try? Data(newValue.utf8).write(to: Self.stateFile, options: .atomic)
            } else {
                try? FileManager.default.removeItem(at: Self.stateFile)
            }
        }
    }

    static let stateFile = URL.applicationSupportDirectory.appending(path: "state/state.json")

    /// Up to 0.12.0, the state lay where the backup takes it.
    static func moveStateOutOfBackups() {
        guard let old = UserDefaults.standard.string(forKey: Kept.state.rawValue) else { return }
        Kept.state.text = old
        UserDefaults.standard.removeObject(forKey: Kept.state.rawValue)
    }

    /// How much the tiles of each kind may take, 512 MiB at first (CFG-1).
    static var tilesLimitBytes: Int64 { (tilesLimit.text.flatMap { Int64($0) } ?? 512) << 20 }

    /// Switches the overlay off in the page's settings (`app/src/state/settings.ts`). In settings that can't be read, it is off.
    static func switchOverlayOff() {
        let kept = Data((settings.text ?? "").utf8)
        guard var values = try? JSONSerialization.jsonObject(with: kept) as? [String: Any] else { return }
        values["overlay"] = false
        settings.text = String(decoding: try! JSONSerialization.data(withJSONObject: values), as: UTF8.self)
    }

    /// The text as JavaScript. A text in JSON is one there, too.
    var script: String {
        text.map { String(decoding: try! JSONEncoder().encode($0), as: UTF8.self) } ?? "null"
    }
}

extension URL {
    /// Makes this folder, which backups leave out with everything in it (PRIVACY-3).
    func makeFolderOutsideBackups() throws {
        try FileManager.default.createDirectory(at: self, withIntermediateDirectories: true)
        var folder = self
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try folder.setResourceValues(values)
    }
}
