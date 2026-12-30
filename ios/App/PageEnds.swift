/// When the page's process has ended lately. iOS ends it when the iPhone is short of memory.
struct PageEnds {
    private static let most = 3
    private static let within = Duration.seconds(60)

    private var times: [ContinuousClock.Instant] = []

    /// Adds an end. Says whether it is the third one within a minute.
    mutating func areTooMany(with time: ContinuousClock.Instant) -> Bool {
        times = times.filter { time - $0 <= Self.within } + [time]
        return times.count >= Self.most
    }
}
