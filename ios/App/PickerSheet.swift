import UIKit

/// One of the iPhone's own pickers for the date and the time (INFO-4), on a sheet. Dates and times are written as in
/// `app/src/platform/shell.ts`.
final class PickerSheet: UIViewController {
    enum Kind: String {
        case date = "yyyy-MM-dd"
        case time = "HH:mm"
    }

    let picker = UIDatePicker()
    private let kind: Kind
    /// Gets what `OK` has chosen, and nil when the sheet was closed in any other way.
    private let answer: @MainActor (String?) -> Void
    private let format = DateFormatter()
    private var chosen: String?
    private var height: CGFloat = 0

    /// `text` has the selected date, and the first and the last that can be chosen, or the selected time.
    init(_ kind: Kind, _ text: String, answer: @escaping @MainActor (String?) -> Void) {
        self.kind = kind
        self.answer = answer
        super.init(nibName: nil, bundle: nil)
        // No day of this zone lacks an hour.
        let zone = TimeZone(secondsFromGMT: 0)!
        format.locale = Locale(identifier: "en_US_POSIX")
        format.timeZone = zone
        format.dateFormat = kind.rawValue
        let dates = text.split(separator: " ").map { format.date(from: String($0))! }
        // The app's language and a clock of 24 hours. The week begins as in the phone's region.
        var english = Locale.Components(languageCode: .english, languageRegion: Locale.current.region)
        english.hourCycle = .zeroToTwentyThree
        var calendar = Calendar(identifier: .gregorian)
        calendar.locale = Locale(components: english)
        calendar.timeZone = zone
        picker.calendar = calendar
        picker.locale = calendar.locale
        picker.timeZone = zone
        picker.date = dates[0]
        if kind == .date { (picker.minimumDate, picker.maximumDate) = (dates[1], dates[2]) }
    }

    required init?(coder: NSCoder) {
        fatalError("The app has no storyboard")
    }

    /// The sheet with this picker, for the screen to present.
    func sheet() -> UIViewController {
        let sheet = UINavigationController(rootViewController: self)
        sheet.modalPresentationStyle = .formSheet
        sheet.sheetPresentationController?.detents = [.custom { [weak self] _ in self?.height }]
        return sheet
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        title = kind == .date ? "Date" : "Time"
        navigationItem.leftBarButtonItem = UIBarButtonItem(
            primaryAction: UIAction(title: "Cancel") { [weak self] _ in self?.dismiss(animated: true) })
        let ok = UIAction(title: "OK") { [weak self] _ in
            guard let self else { return }
            chosen = format.string(from: picker.date)
            dismiss(animated: true)
        }
        navigationItem.rightBarButtonItem = UIBarButtonItem(primaryAction: ok)
        navigationItem.rightBarButtonItem?.style = .prominent
        picker.datePickerMode = kind == .date ? .date : .time
        picker.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(picker)
        NSLayoutConstraint.activate([
            picker.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            picker.centerXAnchor.constraint(equalTo: view.centerXAnchor),
        ])
        chooseStyle()
        registerForTraitChanges([UITraitVerticalSizeClass.self]) { (sheet: PickerSheet, _) in sheet.chooseStyle() }
    }

    /// A month doesn't fit in the low window of an iPhone on its side.
    private func chooseStyle() {
        picker.preferredDatePickerStyle = kind == .date && traitCollection.verticalSizeClass != .compact ? .inline : .wheels
    }

    /// The sheet is as high as the picker.
    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        let needed = view.safeAreaInsets.top + picker.frame.height + 16
        guard needed != height else { return }
        height = needed
        navigationController?.preferredContentSize = CGSize(width: 375, height: needed)
        navigationController?.sheetPresentationController?.invalidateDetents()
    }

    /// After `OK`, `Cancel` and the swipe down alike.
    override func viewDidDisappear(_ animated: Bool) {
        super.viewDidDisappear(animated)
        answer(chosen)
    }
}
