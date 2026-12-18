package sunshine.app.data

/**
 * A service of `AppGraph` (design D4.5): the graph tells each one, in the order in which it built
 * them, that the app came to the front or went to the background, and closes them in the reverse
 * order when it is dropped. Every member has an empty default, so that the package that fills a
 * service adds what it needs there and never in `AppGraph`.
 */
interface AppService {
    /** The app came to the front (a start or a return; CLOCK-1, POS-4). */
    fun onForeground() {}

    /** The app went to the background. */
    fun onBackground() {}

    /** The graph is dropped (the end of the "process", design D3): stop every timer and task started. */
    fun close() {}
}
