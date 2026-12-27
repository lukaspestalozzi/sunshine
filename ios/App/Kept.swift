import Foundation

/// The texts that the page finds again at its next start (`app/src/platform/shell.ts`). The iPhone's backup includes
/// them, and no tile (PRIVACY-3).
enum Kept: String, CaseIterable {
    case state, settings

    var text: String? {
        get { UserDefaults.standard.string(forKey: rawValue) }
        nonmutating set { UserDefaults.standard.set(newValue, forKey: rawValue) }
    }

    /// The text as JavaScript. A text in JSON is one there, too.
    var script: String {
        text.map { String(decoding: try! JSONEncoder().encode($0), as: UTF8.self) } ?? "null"
    }
}
