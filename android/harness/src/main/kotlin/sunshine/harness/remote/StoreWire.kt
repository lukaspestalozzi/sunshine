package sunshine.harness.remote

import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.os.Bundle
import android.os.Parcel
import org.json.JSONObject
import sunshine.harness.geo.TileKeyH
import sunshine.harness.remote.Wire.readBool
import sunshine.harness.remote.Wire.writeBool
import sunshine.harness.run.Kept
import sunshine.harness.side.StoreOp
import sunshine.harness.world.StoredFormats

/**
 * The app's store while its main process does not run (O6, R9): the provider `StoreProvider` of
 * the agent build, in the app's process `:store`, and the methods of the Binder it answers.
 */
object StoreMethods {
    const val AUTHORITY = "com.sunshine.app.store"

    /** The provider's one method: answers [BINDER]. */
    const val CONNECT = "connect"
    const val BINDER = "store"

    /** One [StoreOp], as [SideMethods.STORE] has it. */
    const val RUN = "store.run"

    /** Ends the process `:store` once the answer is sent. */
    const val EXIT = "store.exit"

    /**
     * Sets every component of the app back to the state its manifest declares (stage 4, L6): the
     * state a fresh install has. `pm clear` keeps the enabled state that the app set at run time,
     * so WorkManager's `RescheduleReceiver`, which it enables while work is owed, would let a
     * broadcast of a later scenario's setup (the time zone's) start the app. Answers [CHANGED].
     */
    const val RESET_COMPONENTS = "store.resetComponents"
    const val CHANGED = "changed"

    /** The only package that may use the store: the driver. */
    const val DRIVER = "sunshine.driver"

    /** The store's side: applies each [RUN] to [context], as the agent applies [SideMethods.STORE]; [EXIT] calls [exit]. */
    fun handler(context: Context, exit: () -> Unit): Rpc.Handler = Rpc.Handler { method, args ->
        when (method) {
            RUN -> {
                val op = StoreWire.getOp(args)
                val result = op.apply(context)
                Bundle().apply { Rpc.putBytes(this, SideMethods.BYTES, Wire.bytes { StoreWire.writeResult(it, op, result) }) }
            }

            EXIT -> {
                exit()
                Bundle()
            }

            RESET_COMPONENTS -> Bundle().apply { putStringArrayList(CHANGED, resetComponents(context)) }

            else -> throw IllegalArgumentException("the store has no method $method")
        }
    }
}

/** [StoreMethods.RESET_COMPONENTS]: the app's own components, each back to its manifest's state; answers those it changed. */
private fun resetComponents(context: Context): ArrayList<String> {
    val pm = context.packageManager
    val flags =
        PackageManager.GET_ACTIVITIES or PackageManager.GET_RECEIVERS or PackageManager.GET_SERVICES or
            PackageManager.GET_PROVIDERS or PackageManager.MATCH_DISABLED_COMPONENTS
    val info = pm.getPackageInfo(context.packageName, flags)
    val names = listOfNotNull(info.activities, info.receivers, info.services, info.providers).flatMap { all -> all.map { it.name } }
    val changed = ArrayList<String>()
    for (name in names) {
        val component = ComponentName(context.packageName, name)
        if (pm.getComponentEnabledSetting(component) == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT) continue
        pm.setComponentEnabledSetting(component, PackageManager.COMPONENT_ENABLED_STATE_DEFAULT, PackageManager.DONT_KILL_APP)
        changed.add(name)
    }
    return changed
}

/**
 * The [StoreOp]s and their results as data (change emulator-driver, design-stages-2-3.md R9): the
 * driver writes an operation, the agent reads it, applies it to the app's files and writes the
 * result, which the driver reads by the same operation.
 */
object StoreWire {
    /** A tile's body, which crosses beside the operation's parcel (stage 4.8). */
    private const val BODY = "body"

    /**
     * Puts [op] into [args]: the operation as a parcel's bytes, and a tile's body under a key of its
     * own, so a large body crosses once, in a shared memory region of its own ([Rpc.putBytes]),
     * and is never also marshalled into the parcel (step 37's tile of 120 MiB, section 5k).
     */
    fun putOp(args: Bundle, op: StoreOp<*>) {
        Rpc.putBytes(args, SideMethods.BYTES, Wire.bytes { writeOp(it, op) })
        if (op is StoreOp.WriteTile) op.answer.body?.let { Rpc.putBytes(args, BODY, it) }
    }

    /** The operation that [putOp] put into [args]. */
    fun getOp(args: Bundle): StoreOp<*> {
        val op = Wire.read(Rpc.getBytes(args, SideMethods.BYTES)!!) { readOp(it) }
        if (op !is StoreOp.WriteTile || op.answer.body == null) return op
        val body = Rpc.getBytes(args, BODY) ?: throw IllegalStateException("the tile ${op.key} came without its body")
        return StoreOp.WriteTile(op.kind, op.key, StoredFormats.TileAnswer(body, op.answer.headers), op.receivedMs, op.claimBy)
    }

    /** Writes [op] without a tile's body, which [putOp] sends beside it; a body is marked by an empty array. */
    fun writeOp(p: Parcel, op: StoreOp<*>) {
        when (op) {
            is StoreOp.SaveAnswers -> {
                p.writeInt(0)
                p.writeInt(op.answers.size)
                op.answers.forEach { writeAnswer(p, it) }
                p.writeInt(op.extraPlaces.size)
                op.extraPlaces.forEach { (place, atMs) ->
                    writePlace(p, place)
                    p.writeLong(atMs)
                }
            }

            is StoreOp.WriteTile -> {
                p.writeInt(1)
                p.writeString(op.kind)
                writeKey(p, op.key)
                p.writeByteArray(op.answer.body?.let { ByteArray(0) })
                writeMap(p, op.answer.headers)
                p.writeLong(op.receivedMs)
                writeLongOrNull(p, op.claimBy)
            }

            is StoreOp.TileBytes -> {
                p.writeInt(2)
                p.writeString(op.kind)
            }

            is StoreOp.PlaceCount -> {
                p.writeInt(3)
                p.writeString(op.title)
            }

            StoreOp.AnswerTexts -> p.writeInt(4)

            is StoreOp.TileState -> {
                p.writeInt(5)
                p.writeString(op.kind)
                writeKey(p, op.key)
            }

            StoreOp.NextRegionId -> p.writeInt(6)

            is StoreOp.WriteRegion -> {
                p.writeInt(7)
                p.writeLong(op.id)
                writeRegion(p, op.region)
            }

            is StoreOp.CommitSettings -> {
                p.writeInt(8)
                writeMap(p, op.rows)
                p.writeBool(op.lastViewOnly)
            }

            StoreOp.BreakSettings -> p.writeInt(9)

            StoreOp.ClearCache -> p.writeInt(10)

            StoreOp.AppFiles -> p.writeInt(11)

            is StoreOp.BackupPlaces -> {
                p.writeInt(12)
                p.writeString(op.kept.name)
            }
        }
    }

    fun readOp(p: Parcel): StoreOp<*> = when (val tag = p.readInt()) {
        0 -> StoreOp.SaveAnswers(
            List(p.readInt()) { readAnswer(p) },
            List(p.readInt()) { readPlace(p) to p.readLong() }
        )

        1 -> StoreOp.WriteTile(
            kind = p.readString()!!,
            key = readKey(p),
            answer = StoredFormats.TileAnswer(p.createByteArray(), readMap(p)),
            receivedMs = p.readLong(),
            claimBy = readLongOrNull(p)
        )

        2 -> StoreOp.TileBytes(p.readString()!!)

        3 -> StoreOp.PlaceCount(p.readString())

        4 -> StoreOp.AnswerTexts

        5 -> StoreOp.TileState(p.readString()!!, readKey(p))

        6 -> StoreOp.NextRegionId

        7 -> StoreOp.WriteRegion(p.readLong(), readRegion(p))

        8 -> StoreOp.CommitSettings(readMap(p), p.readBool())

        9 -> StoreOp.BreakSettings

        10 -> StoreOp.ClearCache

        11 -> StoreOp.AppFiles

        12 -> StoreOp.BackupPlaces(Kept.valueOf(p.readString()!!))

        else -> throw IllegalStateException("no operation on the app's files has the tag $tag")
    }

    /** Writes what [op] answered. */
    fun writeResult(p: Parcel, op: StoreOp<*>, result: Any?) {
        when (op) {
            is StoreOp.SaveAnswers, is StoreOp.WriteTile, is StoreOp.WriteRegion, StoreOp.BreakSettings, StoreOp.ClearCache -> Unit

            is StoreOp.TileBytes, StoreOp.NextRegionId -> p.writeLong(result as Long)

            StoreOp.AppFiles -> {
                @Suppress("UNCHECKED_CAST")
                p.writeStringList(result as List<String>)
            }

            is StoreOp.BackupPlaces -> {
                val placed = result as StoreOp.BackupPlaces.Placed
                p.writeStringList(placed.files)
                p.writeString(placed.dataDir)
                p.writeStringList(placed.never)
                p.writeInt(placed.domains.size)
                for ((domain, folder) in placed.domains) {
                    p.writeString(domain)
                    p.writeString(folder)
                }
            }

            is StoreOp.PlaceCount -> p.writeInt(result as Int)

            StoreOp.AnswerTexts -> {
                @Suppress("UNCHECKED_CAST")
                p.writeStringList(result as List<String>)
            }

            is StoreOp.TileState -> {
                val reading = result as StoreOp.TileState.Reading
                writeLongOrNull(p, reading.fileBytes)
                val row = reading.row
                p.writeBool(row != null)
                if (row != null) {
                    p.writeBool(row.notPublished)
                    p.writeLong(row.size)
                    p.writeLong(row.receivedMs)
                    p.writeString(row.headers)
                }
            }

            is StoreOp.CommitSettings -> {
                val written = result as StoreOp.CommitSettings.Result
                p.writeValue(written.startAt)
                p.writeString(written.notWritten)
            }
        }
    }

    /** Reads what [op] answered, as [writeResult] wrote it. */
    @Suppress("UNCHECKED_CAST")
    fun <R> readResult(p: Parcel, op: StoreOp<R>): R = when (op) {
        is StoreOp.SaveAnswers, is StoreOp.WriteTile, is StoreOp.WriteRegion, StoreOp.BreakSettings, StoreOp.ClearCache -> Unit

        is StoreOp.TileBytes, StoreOp.NextRegionId -> p.readLong()

        StoreOp.AppFiles -> p.createStringArrayList()!!

        is StoreOp.BackupPlaces -> StoreOp.BackupPlaces.Placed(
            p.createStringArrayList()!!,
            p.readString()!!,
            p.createStringArrayList()!!,
            List(p.readInt()) { p.readString()!! to p.readString() }
        )

        is StoreOp.PlaceCount -> p.readInt()

        StoreOp.AnswerTexts -> p.createStringArrayList()!!

        is StoreOp.TileState -> {
            val fileBytes = readLongOrNull(p)
            val row =
                if (p.readBool()) {
                    StoredFormats.TileRow(p.readBool(), p.readLong(), p.readLong(), p.readString()!!)
                } else {
                    null
                }
            StoreOp.TileState.Reading(fileBytes, row)
        }

        is StoreOp.CommitSettings -> StoreOp.CommitSettings.Result(p.readValue(StoreWire::class.java.classLoader), p.readString())
    } as R

    private fun writeKey(p: Parcel, key: TileKeyH) {
        p.writeInt(key.z)
        p.writeInt(key.x)
        p.writeInt(key.y)
    }

    private fun readKey(p: Parcel) = TileKeyH(p.readInt(), p.readInt(), p.readInt())

    private fun writeMap(p: Parcel, map: Map<String, String>) {
        p.writeInt(map.size)
        for ((key, value) in map) {
            p.writeString(key)
            p.writeString(value)
        }
    }

    private fun readMap(p: Parcel): Map<String, String> {
        val map = LinkedHashMap<String, String>()
        repeat(p.readInt()) { map[p.readString()!!] = p.readString()!! }
        return map
    }

    private fun writeLongOrNull(p: Parcel, value: Long?) {
        p.writeBool(value != null)
        if (value != null) p.writeLong(value)
    }

    private fun readLongOrNull(p: Parcel): Long? = if (p.readBool()) p.readLong() else null

    private fun writePlace(p: Parcel, place: StoredFormats.Place) {
        p.writeString(place.obj)
        p.writeString(place.title)
        p.writeString(place.feature.toString())
    }

    private fun readPlace(p: Parcel) = StoredFormats.Place(p.readString()!!, p.readString()!!, JSONObject(p.readString()!!))

    private fun writeAnswer(p: Parcel, a: StoredFormats.Answer) {
        p.writeString(a.text)
        p.writeDouble(a.biasLat)
        p.writeDouble(a.biasLon)
        p.writeString(a.body)
        p.writeInt(a.places.size)
        a.places.forEach { writePlace(p, it) }
        p.writeLong(a.receivedMs)
    }

    private fun readAnswer(p: Parcel) = StoredFormats.Answer(
        text = p.readString()!!,
        biasLat = p.readDouble(),
        biasLon = p.readDouble(),
        body = p.readString()!!,
        places = List(p.readInt()) { readPlace(p) },
        receivedMs = p.readLong()
    )

    private fun writeRegion(p: Parcel, r: StoredFormats.Region) {
        for (value in doubleArrayOf(r.centerLat, r.centerLon, r.zoom, r.widthPt, r.heightPt, r.south, r.west, r.north, r.east)) {
            p.writeDouble(value)
        }
        p.writeLong(r.addedMs)
        p.writeLong(r.bytes)
        writeLongOrNull(p, r.completedMs)
        p.writeInt(r.tiles.size)
        for ((kind, key, flag) in r.tiles) {
            p.writeString(kind)
            writeKey(p, key)
            p.writeBool(flag)
        }
    }

    private fun readRegion(p: Parcel) = StoredFormats.Region(
        centerLat = p.readDouble(),
        centerLon = p.readDouble(),
        zoom = p.readDouble(),
        widthPt = p.readDouble(),
        heightPt = p.readDouble(),
        south = p.readDouble(),
        west = p.readDouble(),
        north = p.readDouble(),
        east = p.readDouble(),
        addedMs = p.readLong(),
        bytes = p.readLong(),
        completedMs = readLongOrNull(p),
        tiles = List(p.readInt()) { Triple(p.readString()!!, readKey(p), p.readBool()) }
    )
}
