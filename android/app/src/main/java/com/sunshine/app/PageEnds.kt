package com.sunshine.app

import org.json.JSONException
import org.json.JSONObject

/**
 * Counts how often the page's process ends. On a phone that is short of memory, the page could end again and again while it
 * shows `Sun and shade`, the part that needs the most.
 */
class PageEnds {
    private val times = ArrayDeque<Long>()

    /** Counts an end at a time in ms. Says whether it is at least the third one within 60 s. */
    fun areTooMany(now: Long): Boolean {
        times.addLast(now)
        times.removeAll { now - it > WITHIN_MS }
        return times.size >= TOO_MANY
    }

    companion object {
        private const val TOO_MANY = 3
        private const val WITHIN_MS = 60_000L

        /** The kept settings with `Sun and shade` off. What the page can't read stays: it takes the defaults then, and there it is off. */
        fun withoutOverlay(settings: String): String =
            try {
                JSONObject(settings).put("overlay", false).toString()
            } catch (_: JSONException) {
                settings
            }
    }
}
