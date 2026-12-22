// What the harness app on the simulator says of the device around it, by UIKit's own readings: the
// answers of `AgentController` to the queries `harness-…`, as JSON in one text. The model has none of
// it. Trust-critical (QA-8).

/// `harness-device`: the device's settings as the running app has them.
public struct DeviceReading: Sendable, Codable, Equatable {
  /// UIKit's name of the text size without its beginning, such as `L` or `AccessibilityXXXL`.
  public var textSize = "L"
  public var isDark = false
  public var reduceMotion = false
  /// The window on the screen, and the screen as it is turned now, in pt.
  public var window = ScreenRect(x: 0, y: 0, width: 0, height: 0)
  public var screen = ScreenRect(x: 0, y: 0, width: 0, height: 0)
  /// Whether an app has been launched in this process.
  public var hasApp = false
  /// Whether the system's question for the location is open.
  public var asksForLocation = false
  /// Milliseconds since the system took the scene's state, once the app has left the front.
  public var savedForMs: Double?
  public init() {}
}

/// `harness-elements`: what XCTest does not give of the accessibility tree.
public struct ScreenReading: Sendable, Codable, Equatable {
  /// An element with an identifier, as UIKit's accessibility has it.
  public struct Item: Sendable, Codable, Equatable {
    public var id: String
    public var frame: ScreenRect
    public var isHeading = false
    public var isAdjustable = false
    /// The names of its custom actions.
    public var actions: [String] = []
    /// The role by which the app declares it (`HostedElement.hostedRole`): for the groups, options,
    /// pages and dialogs, for which iOS has no trait.
    public var declaredRole: String?
    /// The parts of its text that stand on lines of their own, and a slider's stops.
    public var lines: [String] = []
    public var stops: [String] = []
    /// The links that the app declares in its line, where UIKit's accessibility has them. XCTest hangs a
    /// link on whatever view holds it, and calls one that is a button a button.
    public var links: [Link] = []
    public init(id: String, frame: ScreenRect) {
      self.id = id
      self.frame = frame
    }
  }
  public struct Link: Sendable, Codable, Equatable {
    public var text: String
    public var frame: ScreenRect
    public init(text: String, frame: ScreenRect) {
      self.text = text
      self.frame = frame
    }
  }
  public struct Scroller: Sendable, Codable, Equatable {
    public var frame: ScreenRect
    /// The part of it that no bar and no inset covers.
    public var visible: ScreenRect?
    public var offset, contentHeight, visibleHeight: Double
    public init(frame: ScreenRect, offset: Double, contentHeight: Double, visibleHeight: Double) {
      self.frame = frame
      self.offset = offset
      self.contentHeight = contentHeight
      self.visibleHeight = visibleHeight
    }
  }
  public var items: [Item] = []
  public var scrollers: [Scroller] = []
  /// Where the text field stands that takes what is typed.
  public var focus: ScreenRect?
  public var asksForLocation = false
  /// The debug box's lines that are not drawn, because they have given way for lack of room (VIEW-11).
  public var givenWay: [String] = []
  /// The label, the value and the traits of every node that has a label or a value: by them the driver sees
  /// that a snapshot which it has kept is out of date.
  public var words: [String] = []
  public init() {}
}

/// `harness-files`: a file of the app's container.
public struct FileReading: Sendable, Codable, Equatable {
  /// From the container's folder, such as `Library/Preferences/com.sunshine.app.plist`.
  public var path: String
  /// Whether a backup of the device takes it: it is not in a folder that the system leaves out, and
  /// neither it nor a folder around it is excluded.
  public var isBackedUp: Bool
  public init(path: String, isBackedUp: Bool) {
    self.path = path
    self.isBackedUp = isBackedUp
  }
}
