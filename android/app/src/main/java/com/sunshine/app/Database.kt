package com.sunshine.app

import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteException
import java.io.File

/**
 * A database in a file of its own. One that fails never stops the app: what can't be read isn't there, and what can't be
 * written isn't kept.
 *
 * @param prepare makes the tables, each time the file is opened
 */
class Database(private val file: File, private val prepare: (SQLiteDatabase) -> Unit) {
    private var open: SQLiteDatabase? = null

    /** Uses the database, and gives nothing when that fails. */
    fun <T> attempt(use: (SQLiteDatabase) -> T): T? =
        try {
            use(open ?: open().also { open = it })
        } catch (_: SQLiteException) {
            // Android closes and removes a database that is damaged. The next use begins a new one.
            if (open?.isOpen == false) open = null
            null
        }

    /**
     * Removes the file, so that it also works on a full phone and with a damaged file.
     *
     * @return whether nothing is left
     */
    fun clear(): Boolean {
        open?.close()
        open = null
        SQLiteDatabase.deleteDatabase(file)
        return !file.exists()
    }

    private fun open(): SQLiteDatabase {
        file.parentFile!!.mkdirs()
        val how =
            SQLiteDatabase.OpenParams.Builder()
                .addOpenFlags(SQLiteDatabase.CREATE_IF_NECESSARY or SQLiteDatabase.ENABLE_WRITE_AHEAD_LOGGING)
                // What is lost with the phone's power costs a request.
                .setSynchronousMode("NORMAL")
                .build()
        val database = SQLiteDatabase.openDatabase(file, how)
        try {
            prepare(database)
        } catch (e: SQLiteException) {
            database.close()
            throw e
        }
        return database
    }
}
