package sunshine.core

import java.util.Locale

// The recent entries of place search (FIND-8): what is recorded, and the order kept.

/** The recent entries kept and shown at most (FIND-8). */
const val RECENT_LIMIT = 5

/** The second line of a recent text (FIND-8). */
const val RECENT_TEXT_LINE = "search"

/** One recent entry of the search (FIND-8): a chosen place, or a text the page was left with. */
sealed interface RecentEntry {
    /** A chosen place, shown as in FIND-4. */
    data class Chosen(val place: Place) : RecentEntry

    /** A text left without a choice, trimmed and with its whitespace collapsed. */
    data class Typed(val text: String) : RecentEntry
}

/**
 * What the search page records when it is left with [typed] in its field and no choice (FIND-8):
 * the text trimmed and with its whitespace collapsed; null where that is empty or where the text
 * is coordinates (FIND-6), which are never recorded.
 */
fun recentTextOf(typed: String): RecentEntry.Typed? {
    val text = collapseWhitespace(typed)
    if (text.isEmpty() || parseCoords(typed) != null) return null
    return RecentEntry.Typed(text)
}

/** What choosing [place] records (FIND-8): the place, or null for the entry of typed coordinates (FIND-6). */
fun recentPlaceOf(place: Place): RecentEntry.Chosen? = if (place.key == COORDINATES_KIND) null else RecentEntry.Chosen(place)

/** Whether [a] and [b] are the same recent entry (FIND-8): the same map object, or the same text ignoring case. */
fun sameRecent(a: RecentEntry, b: RecentEntry): Boolean = when {
    a is RecentEntry.Chosen && b is RecentEntry.Chosen -> a.place.key == b.place.key
    a is RecentEntry.Typed && b is RecentEntry.Typed -> a.text.lowercase(Locale.ROOT) == b.text.lowercase(Locale.ROOT)
    else -> false
}

/**
 * The recent entries [list] (the most recent first) after [entry] is recorded (FIND-8): an entry
 * that is already recorded moves to the top as it was first recorded, any other goes to the top;
 * only the [RECENT_LIMIT] most recent are kept.
 */
fun withRecent(list: List<RecentEntry>, entry: RecentEntry): List<RecentEntry> {
    val earlier = list.firstOrNull { sameRecent(it, entry) }
    val rest = if (earlier == null) list else list.filter { it !== earlier }
    return (listOf(earlier ?: entry) + rest).take(RECENT_LIMIT)
}
