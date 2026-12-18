package sunshine.app.ui.pages

import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.state.SearchState
import sunshine.app.testhook.TestIds
import sunshine.app.ui.look.MinTouch
import sunshine.app.ui.look.PageMargin
import sunshine.app.ui.look.PageScaffold
import sunshine.app.ui.look.Palette
import sunshine.app.ui.look.Symbol
import sunshine.app.ui.look.SymbolButton
import sunshine.app.ui.look.TypeScale
import sunshine.core.Place
import sunshine.core.RECENT_TEXT_LINE
import sunshine.core.RecentEntry
import sunshine.core.secondLine

/** The texts of the Search page. */
object SearchTexts {
    const val TITLE = "Search"

    /** The heading of the recent entries (FIND-8). */
    const val RECENT = "Recent"

    /** The field's accessible name (LOOK-5); its placeholder is [SearchState.PLACEHOLDER]. */
    const val FIELD_NAME = "Search places"
    const val CLEAR = "Clear"
    const val PHOTON = "Photon"
    const val PHOTON_ADDRESS = "https://photon.komoot.io/"
    const val OSM = "OpenStreetMap"
    const val OSM_ADDRESS = "https://www.openstreetmap.org/copyright"

    /**
     * The search attribution (SRC-2), word by word, each link a word of its own: its visible text,
     * the words joined by one space, is `Search: Photon by komoot, © OpenStreetMap contributors`.
     */
    val ATTRIBUTION: List<Pair<String, String?>> = listOf(
        "Search:" to null,
        PHOTON to PHOTON_ADDRESS,
        "by" to null,
        "komoot," to null,
        "©" to null,
        OSM to OSM_ADDRESS,
        "contributors" to null
    )
}

/**
 * The `Search` page (FIND-1 to FIND-7): the field, empty and focused with the keyboard shown at
 * each opening, the notice line, the results with their texts, and the search attribution at the
 * end of the list while it has entries. The search itself is [SearchState]'s; the page only shows
 * it. Each opening of the page starts a new search session (an empty field), and leaving the page
 * ends it, so a later opening starts empty again (FIND-1); the session lives in the graph, so a
 * change of the window keeps the text (VIEW-4).
 */
@Composable
fun SearchPage(graph: AppGraph, modifier: Modifier = Modifier) {
    val search = graph.search
    DisposableEffect(search) {
        val session = search.open()
        onDispose { search.leave(session) }
    }
    PageScaffold(
        title = SearchTexts.TITLE,
        onBack = { graph.router.back() },
        modifier = modifier.searchPage(),
        backModifier = Modifier.searchBack(),
        scrolling = false
    ) {
        SearchBar(graph)
        SearchNotice(graph)
        SearchResults(graph, Modifier.weight(1f))
    }
}

/** The page's test id. */
fun Modifier.searchPage(): Modifier = testTag(TestIds.SEARCH_PAGE)

/** The test id of the page's back arrow `Back` (VIEW-2): back to the map. */
fun Modifier.searchBack(): Modifier = testTag(TestIds.SEARCH_BACK)

/** The field in its outline, with the clear button at its end while it holds text (FIND-1). */
@Composable
private fun SearchBar(graph: AppGraph) {
    val shape = RoundedCornerShape(24.dp)
    Row(
        Modifier
            .fillMaxWidth()
            .padding(horizontal = PageMargin, vertical = 4.dp)
            .heightIn(min = MinTouch)
            .border(1.dp, Palette.Slate, shape)
            .padding(start = 16.dp, end = 4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        SearchField(graph, Modifier.weight(1f))
        if (graph.search.text.value.isNotEmpty()) SearchClear(graph)
    }
}

/**
 * The search field (FIND-1, FIND-2): `Search places or coordinates` in Slate while empty (LOOK-5:
 * a placeholder, at least 5:1), focused with the keyboard shown when the page opens. Each change of
 * its text is a change for the search (FIND-2). The keyboard's search key only hides the keyboard:
 * the search already runs as the user types.
 */
@Composable
fun SearchField(graph: AppGraph, modifier: Modifier = Modifier) {
    val search = graph.search
    val text = search.text.value
    val focus = remember { FocusRequester() }
    val keyboard = LocalSoftwareKeyboardController.current
    LaunchedEffect(focus) {
        focus.requestFocus()
        keyboard?.show()
    }
    BasicTextField(
        value = text,
        onValueChange = { search.type(it) },
        modifier = modifier
            .heightIn(min = MinTouch)
            .focusRequester(focus)
            .testTag(TestIds.SEARCH_FIELD)
            .semantics { contentDescription = SearchTexts.FIELD_NAME },
        singleLine = true,
        textStyle = TypeScale.bodyLarge.copy(color = Palette.Ink),
        cursorBrush = SolidColor(Palette.Ink),
        keyboardOptions = KeyboardOptions(
            capitalization = KeyboardCapitalization.None,
            autoCorrectEnabled = false,
            keyboardType = KeyboardType.Text,
            imeAction = ImeAction.Search
        ),
        keyboardActions = KeyboardActions(onSearch = { keyboard?.hide() }),
        decorationBox = { field ->
            Box(Modifier.fillMaxWidth().padding(vertical = 12.dp), contentAlignment = Alignment.CenterStart) {
                if (text.isEmpty()) Text(SearchState.PLACEHOLDER, style = TypeScale.bodyLarge, color = Palette.Slate)
                field()
            }
        }
    )
}

/** The field's clear button `Clear` (FIND-1, LOOK-5), shown while the field holds text. */
@Composable
fun SearchClear(graph: AppGraph, modifier: Modifier = Modifier) {
    SymbolButton(Symbol.CLOSE, SearchTexts.CLEAR, { graph.search.clear() }, modifier.testTag(TestIds.SEARCH_CLEAR))
}

/**
 * The notice line (FIND-3) under the field. It is one polite live region that stays in place, so
 * that each notice is announced as a change of its text without moving the focus (LOOK-5); without
 * a notice it is empty and of no height, which shows nothing.
 */
@Composable
fun SearchNotice(graph: AppGraph, modifier: Modifier = Modifier) {
    val notice = graph.search.notice.value
    val place = if (notice == null) Modifier.height(0.dp) else Modifier.padding(horizontal = PageMargin, vertical = 4.dp)
    Text(
        notice ?: "",
        modifier
            .fillMaxWidth()
            .then(place)
            .testTag(TestIds.SEARCH_NOTICE)
            .semantics { liveRegion = LiveRegionMode.Polite },
        style = TypeScale.bodySmall,
        color = Palette.Slate
    )
}

/**
 * The list (FIND-4): while the text is empty, the heading `Recent` and the recent entries
 * (FIND-8), without the search attribution; else at most 10 entries, `No places found` where it is empty after an answer, or
 * offline or after a failure without a matching saved place (FIND-3), and the search attribution
 * at its end while it has entries (FIND-1, SRC-2). It scrolls, and starts at its top whenever its
 * entries change. All its entries are in the tree, so each can be read and tapped.
 */
@Composable
fun SearchResults(graph: AppGraph, modifier: Modifier = Modifier) {
    val search = graph.search
    val results = search.results.value
    val recents = search.recents.value
    val scroll = rememberScrollState()
    LaunchedEffect(results, recents) { scroll.scrollTo(0) }
    Column(modifier.fillMaxWidth().verticalScroll(scroll).testTag(TestIds.SEARCH_RESULTS)) {
        if (recents.isNotEmpty()) {
            SearchRecentHeading()
            recents.forEachIndexed { i, entry -> SearchRecent(graph, i + 1, entry) }
        }
        results.forEachIndexed { i, place -> SearchResult(graph, i + 1, place) }
        if (search.noneFound.value) SearchNoneFound(graph)
        if (results.isNotEmpty()) SearchAttribution(graph)
    }
}

/** The heading `Recent` above the recent entries (FIND-8). */
@Composable
fun SearchRecentHeading(modifier: Modifier = Modifier) {
    Text(
        SearchTexts.RECENT,
        modifier
            .fillMaxWidth()
            .padding(start = PageMargin, end = PageMargin, top = 12.dp, bottom = 4.dp)
            .testTag(TestIds.SEARCH_RECENT_HEADING)
            .semantics { heading() },
        style = TypeScale.titleSmall,
        color = Palette.Slate
    )
}

/**
 * The [n]-th recent entry, `search-recent-<n>` (FIND-8): a place as a result shows (FIND-4), with
 * its distance from the map centre; a text as its title with `search` as its second line and no
 * distance. At least 48 dp high (LOOK-5). A tap chooses it ([SearchState.chooseRecent]).
 */
@Composable
fun SearchRecent(graph: AppGraph, n: Int, entry: RecentEntry, modifier: Modifier = Modifier) {
    val keyboard = LocalSoftwareKeyboardController.current
    val place = (entry as? RecentEntry.Chosen)?.place
    Row(
        modifier
            .fillMaxWidth()
            .heightIn(min = MinTouch)
            .testTag(TestIds.searchRecent(n))
            .clickable(role = Role.Button) {
                if (place != null) keyboard?.hide()
                graph.search.chooseRecent(entry)
            }
            .padding(horizontal = PageMargin, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Column(Modifier.weight(1f)) {
            SearchRecentTitle(n, entry)
            SearchRecentLine(n, entry)
        }
        if (place != null) SearchRecentDistance(graph, n, place)
    }
}

/** A recent entry's title (FIND-8): a place's title (FIND-4), or the text itself. */
@Composable
fun SearchRecentTitle(n: Int, entry: RecentEntry, modifier: Modifier = Modifier) {
    val title = when (entry) {
        is RecentEntry.Chosen -> entry.place.title
        is RecentEntry.Typed -> entry.text
    }
    Text(title, modifier.testTag(TestIds.searchRecentTitle(n)), style = TypeScale.bodyLarge, color = Palette.Ink)
}

/** A recent entry's second line (FIND-8): a place's as FIND-4 writes it, or `search` for a text. */
@Composable
fun SearchRecentLine(n: Int, entry: RecentEntry, modifier: Modifier = Modifier) {
    val line = when (entry) {
        is RecentEntry.Chosen -> secondLine(entry.place)
        is RecentEntry.Typed -> RECENT_TEXT_LINE
    }
    Text(line, modifier.testTag(TestIds.searchRecentLine(n)), style = TypeScale.bodySmall, color = Palette.Slate)
}

/** A recent place's distance from the map centre at the page's opening (FIND-8, FIND-1); a text has none. */
@Composable
fun SearchRecentDistance(graph: AppGraph, n: Int, place: Place, modifier: Modifier = Modifier) {
    Text(
        graph.search.distance(place),
        modifier.testTag(TestIds.searchRecentDistance(n)),
        style = TypeScale.bodySmall,
        color = Palette.Slate
    )
}

/** `No places found` (FIND-3), announced politely when it appears. */
@Composable
fun SearchNoneFound(graph: AppGraph, modifier: Modifier = Modifier) {
    Text(
        SearchState.NONE_FOUND,
        modifier
            .fillMaxWidth()
            .padding(horizontal = PageMargin, vertical = 12.dp)
            .testTag(TestIds.SEARCH_NONE_FOUND)
            .semantics { liveRegion = LiveRegionMode.Polite },
        style = TypeScale.bodyLarge,
        color = Palette.Ink
    )
}

/**
 * The [n]-th entry of the list, `search-result-<n>` (FIND-4): its title and under it the second
 * line, its distance from the map centre at the right; at least 48 dp high, growing with its text
 * (LOOK-5). A tap chooses it (FIND-7).
 */
@Composable
fun SearchResult(graph: AppGraph, n: Int, place: Place, modifier: Modifier = Modifier) {
    val keyboard = LocalSoftwareKeyboardController.current
    Row(
        modifier
            .fillMaxWidth()
            .heightIn(min = MinTouch)
            .testTag(TestIds.searchResult(n))
            .clickable(role = Role.Button) {
                keyboard?.hide()
                graph.search.choose(place)
            }
            .padding(horizontal = PageMargin, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Column(Modifier.weight(1f)) {
            SearchResultTitle(graph, n, place)
            SearchResultLine(graph, n, place)
        }
        SearchResultDistance(graph, n, place)
    }
}

/** An entry's title (FIND-4). */
@Composable
fun SearchResultTitle(graph: AppGraph, n: Int, place: Place, modifier: Modifier = Modifier) {
    Text(place.title, modifier.testTag(TestIds.searchResultTitle(n)), style = TypeScale.bodyLarge, color = Palette.Ink)
}

/** An entry's second line, `<kind> · <place>, <region>, <country code>` (FIND-4). */
@Composable
fun SearchResultLine(graph: AppGraph, n: Int, place: Place, modifier: Modifier = Modifier) {
    Text(secondLine(place), modifier.testTag(TestIds.searchResultLine(n)), style = TypeScale.bodySmall, color = Palette.Slate)
}

/** An entry's distance from the map centre at the page's opening (FIND-1, FIND-4). */
@Composable
fun SearchResultDistance(graph: AppGraph, n: Int, place: Place, modifier: Modifier = Modifier) {
    Text(
        graph.search.distance(place),
        modifier.testTag(TestIds.searchResultDistance(n)),
        style = TypeScale.bodySmall,
        color = Palette.Slate
    )
}

/**
 * The search attribution at the end of the list (FIND-1, SRC-2): `Search: Photon by komoot, ©
 * OpenStreetMap contributors`, with `Photon` and `OpenStreetMap` links that open outside the app
 * (VIEW-2). The words wrap as a line of text does; each link is a word of its own, an underlined
 * link to the screen reader, which a tap anywhere on it, at least 48 dp around (LOOK-5), opens.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SearchAttribution(graph: AppGraph, modifier: Modifier = Modifier) {
    val space = with(LocalDensity.current) { (TypeScale.bodySmall.fontSize * 0.3f).toDp() }
    FlowRow(
        modifier
            .fillMaxWidth()
            .testTag(TestIds.SEARCH_ATTRIBUTION)
            .padding(horizontal = PageMargin, vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(space),
        itemVerticalAlignment = Alignment.CenterVertically
    ) {
        for ((word, address) in SearchTexts.ATTRIBUTION) {
            if (address == null) {
                Text(word, style = TypeScale.bodySmall, color = Palette.Slate)
            } else {
                AttributionLink(graph, word, address)
            }
        }
    }
}

/** One link of the search attribution: [word], underlined, opening [address] outside the app. */
@Composable
private fun AttributionLink(graph: AppGraph, word: String, address: String) {
    val open = { graph.platform.device.open(address) }
    val linked = remember(word, address) { linkedWord(word, address) { graph.platform.device.open(address) } }
    Text(linked, Modifier.clickable(onClick = open), style = TypeScale.bodySmall, color = Palette.Ink)
}

/** [word] as one link to [address]: underlined in Ink, and [open] when the link itself is activated. */
private fun linkedWord(word: String, address: String, open: () -> Unit): AnnotatedString = buildAnnotatedString {
    val style = TextLinkStyles(SpanStyle(color = Palette.Ink, textDecoration = TextDecoration.Underline))
    withLink(LinkAnnotation.Clickable(address, style) { open() }) { append(word) }
}
