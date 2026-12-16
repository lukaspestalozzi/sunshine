package sunshine.app.ui.pages

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.testhook.TestIds
import sunshine.core.Place

/**
 * The `Search` page (FIND-1 to FIND-7): the field, empty and focused with the keyboard at opening,
 * the notice line, the results with their texts, and the search attribution at the end of the list.
 * Package 24 writes it.
 */
@Composable
fun SearchPage(graph: AppGraph, modifier: Modifier = Modifier) {
    PageFrame(
        modifier.testTag(TestIds.SEARCH_PAGE),
        back = { SearchBack(graph) },
        title = {
            Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically) {
                SearchField(graph, Modifier.weight(1f))
                if (graph.search.text.value.isNotEmpty()) SearchClear(graph)
            }
        }
    ) {
        SearchNotice(graph)
        SearchResults(graph)
    }
}

/** The page's back arrow (VIEW-2): back to the map. */
@Composable
fun SearchBack(graph: AppGraph, modifier: Modifier = Modifier) {
    BackArrow(modifier.testTag(TestIds.SEARCH_BACK)) { graph.router.back() }
}

/** The search field (FIND-1): `Search places or coordinates` while empty. */
@Composable
fun SearchField(graph: AppGraph, modifier: Modifier = Modifier) {
    val text = graph.search.text.value
    BasicTextField(
        value = text,
        onValueChange = { graph.search.type(it) },
        singleLine = true,
        modifier = modifier.heightIn(min = 48.dp).testTag(TestIds.SEARCH_FIELD).semantics { contentDescription = "Search places" },
        decorationBox = { field ->
            Box(contentAlignment = Alignment.CenterStart) {
                if (text.isEmpty()) Text("Search places or coordinates")
                field()
            }
        }
    )
}

/** The field's clear button, `Clear` (FIND-1, LOOK-5), while it holds text. */
@Composable
fun SearchClear(graph: AppGraph, modifier: Modifier = Modifier) {
    Box(
        modifier
            .size(48.dp)
            .testTag(TestIds.SEARCH_CLEAR)
            .clickable(role = Role.Button) { graph.search.type("") }
            .semantics { contentDescription = "Clear" },
        contentAlignment = Alignment.Center
    ) {
        Text("×", Modifier.clearAndSetSemantics {})
    }
}

/** The notice line (FIND-3), announced politely. */
@Composable
fun SearchNotice(graph: AppGraph, modifier: Modifier = Modifier) {
    Text("", modifier.testTag(TestIds.SEARCH_NOTICE).semantics { liveRegion = LiveRegionMode.Polite })
}

/** `No places found` (FIND-3). */
@Composable
fun SearchNoneFound(graph: AppGraph, modifier: Modifier = Modifier) {
    Text("No places found", modifier.testTag(TestIds.SEARCH_NONE_FOUND))
}

/** The list of entries (FIND-4), ending with the search attribution while it has entries. */
@Composable
fun SearchResults(graph: AppGraph, modifier: Modifier = Modifier) {
    Column(modifier.fillMaxWidth().testTag(TestIds.SEARCH_RESULTS)) {}
}

/** The [n]-th entry of the list, `search-result-<n>` (FIND-4): title, second line, distance; a tap chooses it (FIND-7). */
@Composable
fun SearchResult(graph: AppGraph, n: Int, place: Place, modifier: Modifier = Modifier) {
    Column(modifier.fillMaxWidth().heightIn(min = 48.dp).testTag(TestIds.searchResult(n)).clickable(role = Role.Button) {}) {
        SearchResultTitle(graph, n, place)
        SearchResultLine(graph, n, place)
        SearchResultDistance(graph, n, place)
    }
}

/** An entry's title. */
@Composable
fun SearchResultTitle(graph: AppGraph, n: Int, place: Place, modifier: Modifier = Modifier) {
    Text(place.title, modifier.testTag(TestIds.searchResultTitle(n)))
}

/** An entry's second line (FIND-4). */
@Composable
fun SearchResultLine(graph: AppGraph, n: Int, place: Place, modifier: Modifier = Modifier) {
    Text("…", modifier.testTag(TestIds.searchResultLine(n)))
}

/** An entry's distance (FIND-4). */
@Composable
fun SearchResultDistance(graph: AppGraph, n: Int, place: Place, modifier: Modifier = Modifier) {
    Text("…", modifier.testTag(TestIds.searchResultDistance(n)))
}

/** The search attribution at the end of the list (FIND-1, SRC-2): `Search: Photon by komoot, © OpenStreetMap contributors`. */
@Composable
fun SearchAttribution(graph: AppGraph, modifier: Modifier = Modifier) {
    Text("Search: Photon by komoot, © OpenStreetMap contributors", modifier.testTag(TestIds.SEARCH_ATTRIBUTION))
}
