// What every dialog has: the element that the sheet shows, and what its opening does.

@MainActor public protocol DialogModel: AnyObject {
  /// The dialog, with its content and its buttons as children.
  var root: Element { get }
  /// The dialog is about to show: at a tap, or at a return that restores it (VIEW-4).
  func opened()
}
