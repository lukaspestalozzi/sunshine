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

/// `harness-scene`: what the system gave this process of its scene when it started, and what the process
/// before it had handed over (APPLE-3, VIEW-4). It says where a state was lost.
public struct SceneReading: Sendable, Codable, Equatable {
  public struct Activity: Sendable, Codable, Equatable {
    public var type: String
    /// The state in it; nil: it holds none that the app would read.
    public var bytes: Int?
    public init(type: String, bytes: Int?) {
      self.type = type
      self.bytes = bytes
    }
  }
  /// What a process gave when the system last asked it for the scene's state.
  public struct Handed: Sendable, Codable, Equatable {
    public var processID: Int32
    public var activity: Activity?
    /// Whether the app had left the front by then.
    public var isInBackground: Bool
    public init(processID: Int32, activity: Activity?, isInBackground: Bool) {
      self.processID = processID
      self.activity = activity
      self.isInBackground = isInBackground
    }
  }
  /// The scene's name by the system.
  public var session = ""
  /// The activity that came with the scene; nil: none came.
  public var came: Activity?
  /// The answer of the process before this one; nil: the system never asked it.
  public var handed: Handed?
  /// Whether the app is in the background now.
  public var isInBackground = false
  public init() {}

  /// Whether the app gets its state back.
  public var hasState: Bool { came?.bytes != nil }

  public var description: String {
    let given =
      handed.map {
        "process \($0.processID) gave \(Self.text($0.activity)) \($0.isInBackground ? "in the background" : "in front")"
      } ?? "the system asked the process before for nothing"
    return "\(given); the scene \(session.prefix(8)) came with \(Self.text(came))"
  }

  private static func text(_ activity: Activity?) -> String {
    guard let activity else { return "no activity" }
    return "the activity \(activity.type) with \(activity.bytes.map { "\($0) bytes" } ?? "no state")"
  }
}

/// `harness-typed`: the text of the field that has the focus, on the screen and in the app's model. The
/// app hears of a typed text a moment after UIKit shows it.
public struct TypedReading: Sendable, Codable, Equatable {
  public var shown: String?
  public var known: String?
  public init(shown: String? = nil, known: String? = nil) {
    self.shown = shown
    self.known = known
  }

  /// Whether the app knows what `text`, typed after the reading `before`, has made of the field. Keys such
  /// as Return change nothing for sure, so only their arrival in the model can be waited for.
  public func hasTaken(_ text: String, since before: TypedReading) -> Bool {
    guard let shown else { return true }
    let isText = !text.unicodeScalars.contains { $0.value < 0x20 }
    guard !isText || shown != before.shown && shown.contains(text) else { return false }
    // Backspace takes a character where there is one.
    if text == "\u{8}", let old = before.shown, !old.isEmpty, shown == old { return false }
    // An empty field has its placeholder in the model.
    return known == nil || known == shown || shown.isEmpty && (known != before.known || before.shown == shown)
  }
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
