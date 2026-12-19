package sunshine.harness.remote

import android.os.Parcel
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.unit.IntSize
import sunshine.harness.side.A11yAction
import sunshine.harness.side.A11yResult
import sunshine.harness.side.Coverage
import sunshine.harness.side.TouchEvent
import sunshine.harness.side.TouchStep
import sunshine.harness.side.UiAction
import sunshine.harness.side.UiTextLayout

/**
 * How the values of [sunshine.harness.side.UiSource] cross a [Parcel] (design-stages-2-3.md R6,
 * R7): written into bytes on one side, read from them on the other.
 */
internal object Wire {
    fun bytes(write: (Parcel) -> Unit): ByteArray {
        val parcel = Parcel.obtain()
        try {
            write(parcel)
            return parcel.marshall()
        } finally {
            parcel.recycle()
        }
    }

    fun <T> read(bytes: ByteArray, read: (Parcel) -> T): T {
        val parcel = Parcel.obtain()
        try {
            parcel.unmarshall(bytes, 0, bytes.size)
            parcel.setDataPosition(0)
            return read(parcel)
        } finally {
            parcel.recycle()
        }
    }

    fun Parcel.writeOffset(o: Offset) {
        writeFloat(o.x)
        writeFloat(o.y)
    }

    fun Parcel.readOffset(): Offset = Offset(readFloat(), readFloat())

    fun Parcel.writeRect(r: Rect) {
        writeFloat(r.left)
        writeFloat(r.top)
        writeFloat(r.right)
        writeFloat(r.bottom)
    }

    fun Parcel.readRect(): Rect = Rect(readFloat(), readFloat(), readFloat(), readFloat())

    fun Parcel.writeIntSize(s: IntSize) {
        writeInt(s.width)
        writeInt(s.height)
    }

    fun Parcel.readIntSize(): IntSize = IntSize(readInt(), readInt())

    fun Parcel.writeSizePt(s: Size) {
        writeFloat(s.width)
        writeFloat(s.height)
    }

    fun Parcel.readSizePt(): Size = Size(readFloat(), readFloat())

    fun Parcel.writeBool(b: Boolean) = writeInt(if (b) 1 else 0)

    fun Parcel.readBool(): Boolean = readInt() != 0

    fun writeAction(p: Parcel, action: UiAction) {
        when (action) {
            is UiAction.RequestFocus -> p.writeInt(0)

            is UiAction.ScrollBy -> {
                p.writeInt(1)
                p.writeFloat(action.dx)
                p.writeFloat(action.dy)
            }

            is UiAction.ScrollToIndex -> {
                p.writeInt(2)
                p.writeInt(action.index)
            }
        }
    }

    fun readAction(p: Parcel): UiAction = when (val tag = p.readInt()) {
        0 -> UiAction.RequestFocus
        1 -> UiAction.ScrollBy(p.readFloat(), p.readFloat())
        2 -> UiAction.ScrollToIndex(p.readInt())
        else -> error("no action $tag")
    }

    fun writeA11yAction(p: Parcel, action: A11yAction) {
        when (action) {
            is A11yAction.Labelled -> {
                p.writeInt(0)
                p.writeString(action.label)
            }

            is A11yAction.Standard -> {
                p.writeInt(1)
                p.writeInt(action.id)
            }
        }
    }

    fun readA11yAction(p: Parcel): A11yAction = when (val tag = p.readInt()) {
        0 -> A11yAction.Labelled(p.readString()!!)
        1 -> A11yAction.Standard(p.readInt())
        else -> error("no accessibility action $tag")
    }

    fun writeA11yResult(p: Parcel, result: A11yResult) {
        when (result) {
            is A11yResult.Done -> p.writeInt(0)

            is A11yResult.NotOffered -> {
                p.writeInt(1)
                p.writeStringList(result.offered)
            }

            is A11yResult.Refused -> p.writeInt(2)

            is A11yResult.NoProvider -> p.writeInt(3)
        }
    }

    fun readA11yResult(p: Parcel): A11yResult = when (val tag = p.readInt()) {
        0 -> A11yResult.Done
        1 -> A11yResult.NotOffered(p.createStringArrayList()!!)
        2 -> A11yResult.Refused
        3 -> A11yResult.NoProvider
        else -> error("no accessibility result $tag")
    }

    fun writeTouch(p: Parcel, steps: List<TouchStep>) {
        p.writeInt(steps.size)
        for (step in steps) {
            p.writeLong(step.afterMs)
            when (val e = step.event) {
                is TouchEvent.Down -> {
                    p.writeInt(0)
                    p.writeInt(e.pointer)
                    p.writeOffset(e.at)
                }

                is TouchEvent.Move -> {
                    p.writeInt(1)
                    p.writeInt(e.to.size)
                    e.to.forEach { (pointer, at) ->
                        p.writeInt(pointer)
                        p.writeOffset(at)
                    }
                    p.writeLong(e.delayMs)
                }

                is TouchEvent.Up -> {
                    p.writeInt(2)
                    p.writeInt(e.pointer)
                }

                is TouchEvent.Click -> {
                    p.writeInt(3)
                    p.writeOffset(e.at)
                }

                is TouchEvent.Hold -> {
                    p.writeInt(4)
                    p.writeLong(e.ms)
                }
            }
        }
    }

    fun readTouch(p: Parcel): List<TouchStep> = List(p.readInt()) {
        val afterMs = p.readLong()
        val event =
            when (val tag = p.readInt()) {
                0 -> TouchEvent.Down(p.readInt(), p.readOffset())

                1 -> {
                    val to = LinkedHashMap<Int, Offset>()
                    repeat(p.readInt()) { to[p.readInt()] = p.readOffset() }
                    TouchEvent.Move(to, p.readLong())
                }

                2 -> TouchEvent.Up(p.readInt())

                3 -> TouchEvent.Click(p.readOffset())

                4 -> TouchEvent.Hold(p.readLong())

                else -> error("no touch event $tag")
            }
        TouchStep(afterMs, event)
    }

    fun writeTextLayout(p: Parcel, layout: UiTextLayout) {
        p.writeString(layout.text)
        p.writeIntSize(layout.sizePx)
        p.writeInt(layout.lines.size)
        for (line in layout.lines) {
            p.writeInt(line.start)
            p.writeInt(line.end)
            p.writeInt(line.visibleEnd)
            p.writeFloat(line.top)
            p.writeFloat(line.bottom)
            p.writeFloat(line.left)
            p.writeFloat(line.right)
            p.writeBool(line.ellipsized)
        }
        p.writeFloatArray(layout.fontSizesPx.toFloatArray())
    }

    fun readTextLayout(p: Parcel): UiTextLayout {
        val text = p.readString()!!
        val size = p.readIntSize()
        val lines =
            List(p.readInt()) {
                UiTextLayout.Line(
                    start = p.readInt(),
                    end = p.readInt(),
                    visibleEnd = p.readInt(),
                    top = p.readFloat(),
                    bottom = p.readFloat(),
                    left = p.readFloat(),
                    right = p.readFloat(),
                    ellipsized = p.readBool()
                )
            }
        return UiTextLayout(text, size, lines, p.createFloatArray()!!.toList())
    }

    fun writeCoverage(p: Parcel, coverage: Coverage) {
        p.writeInt(coverage.width)
        p.writeInt(coverage.height)
        p.writeFloatArray(coverage.values)
    }

    fun readCoverage(p: Parcel): Coverage = Coverage(p.readInt(), p.readInt(), p.createFloatArray()!!)
}
