import Foundation
import SunshineApp
import SunshinePlatform
import SunshinePresentation
import SunshineState
import Testing

/// The ids are those of STEPS 10.2, and every one belongs to an element of a screen.
@MainActor
struct TestIDsTests {
  /// The ids of iOS, as `tools/spec/vocabulary.mjs` reads them from STEPS.md.
  private static func vocabulary() throws -> [String] {
    struct Vocabulary: Decodable {
      struct Row: Decodable {
        var id: String
        var on: [String]
      }
      var testIds: [Row]
    }
    let root = URL(filePath: #filePath).appending(path: "../../../../").standardized
    let output = FileManager.default.temporaryDirectory.appending(path: "vocabulary-\(UUID().uuidString).json")
    #expect(FileManager.default.createFile(atPath: output.path, contents: nil))
    defer { try? FileManager.default.removeItem(at: output) }
    let node = Process()
    node.executableURL = URL(filePath: "/usr/bin/env")
    node.arguments = ["node", "tools/spec/vocabulary.mjs", "--json"]
    node.currentDirectoryURL = root
    // A file and not a pipe: the text is longer than a pipe holds.
    node.standardOutput = try FileHandle(forWritingTo: output)
    try node.run()
    node.waitUntilExit()
    #expect(node.terminationStatus == 0)
    let read = try JSONDecoder().decode(Vocabulary.self, from: Data(contentsOf: output))
    return read.testIds.filter { $0.on.contains("ios") }.map(\.id)
  }

  @Test func areThoseOfTheVocabulary() throws {
    let expected = try Self.vocabulary()
    #expect(expected.count > 100)
    #expect(Set(TestID.catalogue).symmetricDifference(expected) == [])
    #expect(Set(TestID.catalogue).count == TestID.catalogue.count)
  }

  @Test func numberTheRepeatedElementsFromOne() {
    #expect(TestID.searchResult(1).raw == "search-result-1")
    #expect(TestID.searchRecentDistance(5).raw == "search-recent-5-distance")
    #expect(TestID.regionDelete(12).raw == "region-12-delete")
  }

  @Test func writeAnOptionInKebabCase() {
    #expect(TestID.choiceOption("Degrees, minutes, seconds").raw == "choice-option-degrees-minutes-seconds")
    #expect(TestID.choiceOption("512 MiB").raw == "choice-option-512-mib")
    #expect(TestID.choiceOption("Swiss grid LV95").raw == "choice-option-swiss-grid-lv95")
  }

  @Test func belongEachToOneElementOfItsScreen() {
    let fake = FakePlatform().withStatedHorizon()
    defer { fake.cleanUp() }
    let graph = AppGraph(platform: fake.platform)
    let screen = graph.screen
    screen.search.results.rows = [.result(1), .recent(1)]
    screen.offlineMaps.regions.rows = [RegionRow(1)]
    screen.choice.options.rows = [Element(.choiceOption("Decimal"), .option)]

    let dialogs: [Dialog] = [.date, .clock, .choice(.coordinates), .deleteRegion(1), .licences]
    let trees = Page.allCases.map { screen.root(of: $0) } + dialogs.map { screen.model(of: $0).root }
    var seen: [TestID: ObjectIdentifier] = [:]
    func visit(_ element: Element) {
      if !element.id.isUnnamed {
        // The lines of SRC-2 stand in the hint and in the attribution card, as the same objects.
        let known = seen.updateValue(ObjectIdentifier(element), forKey: element.id)
        #expect(known == nil || known == ObjectIdentifier(element), "two elements with the id \(element.id)")
      }
      element.children.forEach(visit)
    }
    trees.forEach(visit)

    let numbered: [TestID] = [
      .choiceOption("Decimal"), .region(1), .regionName(1), .regionStatus(1), .regionDelete(1), .searchResult(1),
      .searchResultTitle(1), .searchResultLine(1), .searchResultDistance(1), .searchRecent(1), .searchRecentTitle(1),
      .searchRecentLine(1), .searchRecentDistance(1),
    ]
    let missing = (TestID.singles + numbered).filter { seen[$0] == nil }
    #expect(missing.map(\.raw) == [])
    let own: Set<TestID> = [.licencesDialog, .licencesDialogClose]
    #expect(Set(seen.keys).subtracting(TestID.singles + numbered) == own)
  }
}
