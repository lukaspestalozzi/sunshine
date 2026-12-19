package sunshine.harness.side.codec

import android.os.Parcel
import androidx.compose.ui.semantics.AccessibilityAction
import androidx.compose.ui.semantics.CollectionInfo
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.ScrollAxisRange
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.SemanticsPropertyKey
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import sunshine.app.testhook.SunshineSemantics
import sunshine.app.testhook.TapeStep

/**
 * How a node's semantics cross from the app's process to the driver's (change emulator-driver,
 * design-stages-2-3.md S2-D3): one entry per key that the harness reads, matched by the key's
 * name, with a writer to a [Parcel] and a reader. A text keeps its links. Every action is copied as its presence and its
 * label. Any other key crosses only as its name and text, for the tree's description; reading its
 * value throws [NoCodec]. Each entry also carries its text as the app's process wrote it, so the
 * description is the same on both sides.
 */
object SemanticsCodec {
    /** The harness read a key that does not cross (S2-D3): give it a codec. */
    class NoCodec(name: String) : IllegalStateException("the harness reads the semantics key $name, which has no codec (S2-D3)")

    /** A copied action is not called through its value: `UiSource.perform` and `accessibilityAction` call the live one. */
    class NotCallable(label: String?) :
        IllegalStateException("a copied action ($label) is not callable; the harness calls actions through UiSource")

    private enum class Form {
        UNCODED,
        STRING,
        STRINGS,
        LONG,
        DOUBLE,
        BOOLEAN,
        STEPS,
        TEXTS,
        TEXT,
        ROLE,
        LIVE_REGION,
        TOGGLE,
        PROGRESS,
        COLLECTION,
        SCROLL,
        PRESENCE,
        ACTION,
        CUSTOM_ACTIONS
    }

    private val forms: Map<String, Form> =
        buildMap {
            fun put(form: Form, vararg keys: SemanticsPropertyKey<*>) = keys.forEach { put(it.name, form) }
            put(
                Form.STRING,
                SemanticsProperties.TestTag,
                SemanticsProperties.StateDescription,
                SunshineSemantics.Style,
                SunshineSemantics.Fill,
                SunshineSemantics.State,
                SunshineSemantics.Age,
                SunshineSemantics.Symbol,
                SunshineSemantics.Icon,
                SunshineSemantics.SymbolSet
            )
            put(Form.STRINGS, SemanticsProperties.ContentDescription, SunshineSemantics.HourLabels)
            put(Form.LONG, SunshineSemantics.NeedleTime)
            put(Form.DOUBLE, SunshineSemantics.Azimuth, SunshineSemantics.Length)
            put(Form.BOOLEAN, SemanticsProperties.Selected, SemanticsProperties.Focused)
            put(Form.STEPS, SunshineSemantics.Steps)
            put(Form.TEXTS, SemanticsProperties.Text)
            put(Form.TEXT, SemanticsProperties.EditableText)
            put(Form.ROLE, SemanticsProperties.Role)
            put(Form.LIVE_REGION, SemanticsProperties.LiveRegion)
            put(Form.TOGGLE, SemanticsProperties.ToggleableState)
            put(Form.PROGRESS, SemanticsProperties.ProgressBarRangeInfo)
            put(Form.COLLECTION, SemanticsProperties.CollectionInfo)
            put(Form.SCROLL, SemanticsProperties.HorizontalScrollAxisRange, SemanticsProperties.VerticalScrollAxisRange)
            @Suppress("DEPRECATION")
            put(
                Form.PRESENCE,
                SemanticsProperties.Heading,
                SemanticsProperties.Disabled,
                SemanticsProperties.IsDialog,
                SemanticsProperties.SelectableGroup,
                SemanticsProperties.HideFromAccessibility,
                SemanticsProperties.InvisibleToUser,
                SemanticsProperties.LinkTestMarker
            )
            put(Form.CUSTOM_ACTIONS, androidx.compose.ui.semantics.SemanticsActions.CustomActions)
        }

    private val roles =
        listOf(
            Role.Button, Role.Checkbox, Role.Switch, Role.RadioButton, Role.Tab,
            Role.Image, Role.DropdownList, Role.ValuePicker, Role.Carousel
        )
    private val liveRegions = listOf(LiveRegionMode.Polite, LiveRegionMode.Assertive)

    /**
     * Whether the value of [key] crosses: a key of the table, or an action (every action crosses
     * as its presence and label, whatever its key).
     */
    fun codes(key: SemanticsPropertyKey<*>, value: Any? = null): Boolean = key.name in forms || value is AccessibilityAction<*>

    /** The names of the keys of the table; actions besides. */
    val names: Set<String> get() = forms.keys

    /** Writes a node's semantics: each entry's name, its text, and its value where it has a codec. */
    fun write(parcel: Parcel, config: Iterable<Map.Entry<SemanticsPropertyKey<*>, Any?>>) {
        val list = config.toList()
        parcel.writeInt(list.size)
        for ((key, value) in list) {
            parcel.writeString(key.name)
            parcel.writeString(value.toString())
            val form = forms[key.name] ?: if (value is AccessibilityAction<*>) Form.ACTION else Form.UNCODED
            parcel.writeInt(form.ordinal)
            writeValue(parcel, form, value)
        }
    }

    /** Reads what [write] wrote. */
    fun read(parcel: Parcel): Copied {
        val count = parcel.readInt()
        val values = LinkedHashMap<String, Any?>()
        val uncoded = HashSet<String>()
        val entries = ArrayList<Pair<String, String>>(count)
        repeat(count) {
            val name = parcel.readString()!!
            entries += name to parcel.readString()!!
            val form = Form.entries[parcel.readInt()]
            if (form == Form.UNCODED) uncoded += name else values[name] = readValue(parcel, form)
        }
        return Copied(values, uncoded, entries)
    }

    /** A node's semantics as copied: its values by key name, and its entries' texts. */
    class Copied(private val values: Map<String, Any?>, private val uncoded: Set<String>, val entries: List<Pair<String, String>>) {
        @Suppress("UNCHECKED_CAST")
        fun <T> get(key: SemanticsPropertyKey<T>): T? {
            if (key.name in uncoded) throw NoCodec(key.name)
            return values[key.name] as T?
        }

        fun has(key: SemanticsPropertyKey<*>): Boolean = key.name in values || key.name in uncoded
    }

    @Suppress("UNCHECKED_CAST")
    private fun writeValue(parcel: Parcel, form: Form, value: Any?) {
        when (form) {
            Form.UNCODED, Form.PRESENCE -> Unit

            Form.STRING -> parcel.writeString(value as String)

            Form.STRINGS -> parcel.writeStringList(value as List<String>)

            Form.LONG -> parcel.writeLong(value as Long)

            Form.DOUBLE -> parcel.writeDouble(value as Double)

            Form.BOOLEAN -> parcel.writeInt(if (value as Boolean) 1 else 0)

            Form.STEPS -> (value as List<TapeStep>).let { steps ->
                parcel.writeInt(steps.size)
                steps.forEach {
                    parcel.writeLong(it.startMs)
                    parcel.writeString(it.state)
                }
            }

            Form.TEXTS -> (value as List<AnnotatedString>).let { texts ->
                parcel.writeInt(texts.size)
                texts.forEach { writeLinked(parcel, it) }
            }

            Form.TEXT -> parcel.writeString((value as AnnotatedString).text)

            Form.ROLE -> parcel.writeString(named(value, roles))

            Form.LIVE_REGION -> parcel.writeString(named(value, liveRegions))

            Form.TOGGLE -> parcel.writeString((value as ToggleableState).name)

            Form.PROGRESS -> (value as ProgressBarRangeInfo).let {
                parcel.writeFloat(it.current)
                parcel.writeFloat(it.range.start)
                parcel.writeFloat(it.range.endInclusive)
                parcel.writeInt(it.steps)
            }

            Form.COLLECTION -> (value as CollectionInfo).let {
                parcel.writeInt(it.rowCount)
                parcel.writeInt(it.columnCount)
            }

            Form.SCROLL -> (value as ScrollAxisRange).let {
                parcel.writeFloat(it.value())
                parcel.writeFloat(it.maxValue())
                parcel.writeInt(if (it.reverseScrolling) 1 else 0)
            }

            Form.ACTION -> parcel.writeString((value as AccessibilityAction<*>).label)

            Form.CUSTOM_ACTIONS -> parcel.writeStringList((value as List<CustomAccessibilityAction>).map { it.label })
        }
    }

    private fun readValue(parcel: Parcel, form: Form): Any? = when (form) {
        Form.UNCODED -> throw IllegalStateException("an uncoded entry has no value")

        Form.PRESENCE -> Unit

        Form.STRING -> parcel.readString()

        Form.STRINGS -> parcel.createStringArrayList()

        Form.LONG -> parcel.readLong()

        Form.DOUBLE -> parcel.readDouble()

        Form.BOOLEAN -> parcel.readInt() != 0

        Form.STEPS -> List(parcel.readInt()) { TapeStep(parcel.readLong(), parcel.readString()!!) }

        Form.TEXTS -> List(parcel.readInt()) { readLinked(parcel) }

        Form.TEXT -> AnnotatedString(parcel.readString()!!)

        Form.ROLE -> byName(parcel.readString()!!, roles)

        Form.LIVE_REGION -> byName(parcel.readString()!!, liveRegions)

        Form.TOGGLE -> ToggleableState.valueOf(parcel.readString()!!)

        Form.PROGRESS -> ProgressBarRangeInfo(parcel.readFloat(), parcel.readFloat()..parcel.readFloat(), parcel.readInt())

        Form.COLLECTION -> CollectionInfo(parcel.readInt(), parcel.readInt())

        Form.SCROLL -> {
            val value = parcel.readFloat()
            val max = parcel.readFloat()
            ScrollAxisRange({ value }, { max }, parcel.readInt() != 0)
        }

        Form.ACTION -> AccessibilityAction<Function<Boolean>>(parcel.readString(), null)

        Form.CUSTOM_ACTIONS -> parcel.createStringArrayList()!!.map { label ->
            CustomAccessibilityAction(label) { throw NotCallable(label) }
        }
    }

    /**
     * A text with its links (step 120 and the visible text read a link inside a line of text from
     * its `LinkAnnotation`); its other spans stay behind, since the harness reads them from the layout.
     */
    private fun writeLinked(parcel: Parcel, text: AnnotatedString) {
        parcel.writeString(text.text)
        val links = text.getLinkAnnotations(0, text.length)
        parcel.writeInt(links.size)
        for (link in links) {
            parcel.writeInt(link.start)
            parcel.writeInt(link.end)
            when (val item = link.item) {
                is LinkAnnotation.Url -> {
                    parcel.writeInt(0)
                    parcel.writeString(item.url)
                }

                is LinkAnnotation.Clickable -> {
                    parcel.writeInt(1)
                    parcel.writeString(item.tag)
                }

                else -> throw IllegalStateException("no codec for the link $item (S2-D3)")
            }
        }
    }

    private fun readLinked(parcel: Parcel): AnnotatedString {
        val builder = AnnotatedString.Builder(parcel.readString()!!)
        repeat(parcel.readInt()) {
            val start = parcel.readInt()
            val end = parcel.readInt()
            when (val kind = parcel.readInt()) {
                0 -> builder.addLink(LinkAnnotation.Url(parcel.readString()!!), start, end)
                1 -> builder.addLink(LinkAnnotation.Clickable(parcel.readString()!!, linkInteractionListener = null), start, end)
                else -> error("no link of kind $kind")
            }
        }
        return builder.toAnnotatedString()
    }

    private fun named(value: Any?, known: List<Any>): String {
        val name = value.toString()
        check(known.any { it.toString() == name }) { "no codec for the value $name (S2-D3)" }
        return name
    }

    private fun <T : Any> byName(name: String, known: List<T>): T = known.first { it.toString() == name }
}
