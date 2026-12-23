// What stands around the elements: a group with an id, a page that fills the window, its top bar
// (VIEW-1, VIEW-2).
import SunshinePresentation
import SwiftUI
import UIKit

extension EnvironmentValues {
  /// What the system's bars, the device's shape and the keyboard take from the window. The pages fill
  /// the window and keep their content inside these.
  @Entry var windowInsets = EdgeInsets()
}

/// The elements of a group, a card or a list, under the group's own id.
struct ElementGroup<Content: View>: View {
  let element: Element
  let content: () -> Content

  init(_ element: Element, @ViewBuilder content: @escaping () -> Content) {
    self.element = element
    self.content = content
  }

  var body: some View {
    if element.isShown {
      content().described(by: element)
    }
  }
}

/// A page: Paper over the whole window, its content inside the insets. It is as large as the window whatever
/// it holds: what floats over the map is measured at its full height even where it finds no room, and at the
/// largest text a page that grew with it would push an open dialog out of the window (LOOK-5).
struct ElementPage<Content: View>: View {
  let element: Element
  /// The map lies under the system's bars too, and places what floats over it by itself.
  let isEdgeToEdge: Bool
  let content: () -> Content
  @Environment(\.windowInsets) private var insets

  init(_ element: Element, isEdgeToEdge: Bool = false, @ViewBuilder content: @escaping () -> Content) {
    self.element = element
    self.isEdgeToEdge = isEdgeToEdge
    self.content = content
  }

  var body: some View {
    content()
      .padding(isEdgeToEdge ? EdgeInsets() : insets)
      .frame(minWidth: 0, maxWidth: .infinity, minHeight: 0, maxHeight: .infinity, alignment: .topLeading)
      .background(Color(Palette.paper))
      .described(by: element)
  }
}

/// The top bar of a page: its back arrow, and its title or what stands in its place.
struct PageBar<Content: View>: View {
  let back: Element
  let content: () -> Content

  init(back: Element, @ViewBuilder content: @escaping () -> Content) {
    self.back = back
    self.content = content
  }

  var body: some View {
    HStack(spacing: CGFloat(Metrics.gap)) {
      ElementButton(back)
      content()
      Spacer(minLength: 0)
    }
    .padding(.horizontal, CGFloat(Metrics.gap))
  }
}

/// Reads out the status messages when they change, without moving the focus (LOOK-5). A view of its
/// own, because it follows every element of the screen.
struct Announcer: View {
  let screen: ScreenModel

  var body: some View {
    Color(Palette.paper)
      .opacity(0)
      .frame(width: 0, height: 0)
      .accessibilityHidden(true)
      .onChange(of: screen.announcements) { before, now in
        for message in screen.voice.say(newAnnouncements(before, now)) { message.post() }
      }
  }
}

extension Speech {
  /// Reads it out after what VoiceOver is saying, such as the name of what the user has just tapped. An
  /// urgent one cannot be cut off by what VoiceOver says of a new screen.
  @MainActor func post() {
    let how: [NSAttributedString.Key: Any] =
      isUrgent
      ? [.accessibilitySpeechAnnouncementPriority: UIAccessibilityPriority.high.rawValue]
      : [.accessibilitySpeechQueueAnnouncement: true]
    UIAccessibility.post(
      notification: .announcement, argument: NSAttributedString(string: text, attributes: how))
  }
}
