package com.sunshine.app

import java.io.File
import java.util.concurrent.Executors

/** What is kept of the searches (`app/src/platform/port.ts`). */
enum class Shelf {
    PLACES,
    ANSWERS,
    RECENT;

    /** The name of its table. */
    val table = name.lowercase()
}

/**
 * The page's texts for the search, each under its key: saved places, answers and recent entries (FIND-5, FIND-8, KEEP-1).
 * The iPhone has the same in `Shelves.swift`.
 *
 * A thread of its own does everything in the order in which it was asked for, and all answers come on it.
 */
class Shelves(file: File) {
    private val thread = Executors.newSingleThreadExecutor()
    private val database =
        Database(file) { database ->
            for (shelf in Shelf.entries) {
                // A new row gets the highest position, also when it replaces another one.
                val columns = "position INTEGER PRIMARY KEY, key TEXT NOT NULL UNIQUE, text TEXT NOT NULL"
                database.execSQL("CREATE TABLE IF NOT EXISTS ${shelf.table} ($columns)")
            }
        }

    /** Every text on a shelf, the one that was put there first before the others. */
    fun all(shelf: Shelf, answer: (List<String>) -> Unit) = texts("SELECT text FROM ${shelf.table} ORDER BY position", answer = answer)

    fun get(shelf: Shelf, key: String, answer: (String?) -> Unit) =
        texts("SELECT text FROM ${shelf.table} WHERE key = ?", key) { answer(it.firstOrNull()) }

    /** Puts texts there in place of those with the same keys, and removes the oldest beyond the limit. */
    fun put(shelf: Shelf, limit: Int, rows: List<Pair<String, String>>) =
        thread.execute {
            database.attempt { database ->
                database.beginTransaction()
                try {
                    for ((key, text) in rows) database.execSQL("REPLACE INTO ${shelf.table} (key, text) VALUES (?, ?)", arrayOf(key, text))
                    val last = "SELECT position FROM ${shelf.table} ORDER BY position DESC LIMIT 1 OFFSET ?"
                    database.execSQL("DELETE FROM ${shelf.table} WHERE position <= ($last)", arrayOf(limit))
                    database.setTransactionSuccessful()
                } finally {
                    // Android has closed it already when it is damaged.
                    if (database.isOpen) database.endTransaction()
                }
            }
        }

    /** Clears all shelves. [answer] is called with whether that worked. */
    fun clear(answer: (Boolean) -> Unit) = thread.execute { answer(database.clear()) }

    private fun texts(query: String, vararg values: String, answer: (List<String>) -> Unit) =
        thread.execute {
            val texts =
                database.attempt { database ->
                    database.rawQuery(query, values).use { rows -> buildList { while (rows.moveToNext()) add(rows.getString(0)) } }
                }
            answer(texts.orEmpty())
        }
}
