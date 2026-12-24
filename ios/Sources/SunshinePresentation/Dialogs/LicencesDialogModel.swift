// The notices of the bundled works (CFG-3), from `licences.json`, which `ios/scripts/notices.mjs` writes.
import Foundation
import Observation

@MainActor @Observable public final class LicencesDialogModel: DialogModel {
  public let root: Element
  public let title = Element(.unnamed, .heading, text: "Open-source licences")
  /// One row for each work of `licences.json`: its name with the version, its licence, its address and
  /// the paragraphs of its notice.
  public let works = ListElement<Element>(.unnamed)
  public let close = Element(.licencesDialogClose, .button, text: "Close")

  private let missing = Element(.unnamed, .text, text: "The licence notices could not be loaded.")

  @ObservationIgnored private let app: AppState

  public init(_ app: AppState) {
    self.app = app
    root = Element(.licencesDialog, .dialog, name: "Open-source licences", children: [title, works, close])
    close.onActivate = { [app] in app.router.dismissDialog() }
  }

  /// Reads the notices when they are first asked for.
  public func opened() {
    guard works.rows.isEmpty else { return }
    let notices = (try? JSONDecoder().decode(Notices.self, from: app.licences))?.works ?? []
    works.rows =
      notices.isEmpty
      ? [Element(.unnamed, .group, children: [missing])] : notices.map(row)
  }

  private func row(_ work: Notices.Work) -> Element {
    let address = app.linkLine(.unnamed, AttributionLine(text: work.address, links: [(work.address, work.address)]))
    let paragraphs = work.text.components(separatedBy: "\n\n")
      .filter { $0.contains { !$0.isWhitespace } }.map { Element(.unnamed, .text, text: $0) }
    return Element(
      .unnamed, .group,
      children: [
        Element(.unnamed, .heading, text: "\(work.name) \(work.version)"),
        Element(.unnamed, .text, text: work.licence), address,
      ] + paragraphs)
  }
}

private struct Notices: Decodable {
  struct Work: Decodable {
    var name, version, licence, address, text: String
  }

  var works: [Work]
}
