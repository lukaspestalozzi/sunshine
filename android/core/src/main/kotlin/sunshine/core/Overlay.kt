package sunshine.core

// The overlay's cells (OVL-3, OVL-4; design D4.3). Signatures by package 04; package 19 writes the
// bodies.

/**
 * The cells of an overlay over a view: squares of [cellPt] on a lattice fixed to the world at the
 * view's zoom (the website's decision 11). The cell of column c and row r covers the world pt from
 * ((firstColumn + c) · cellPt, (firstRow + r) · cellPt), [columns] × [rows] cells in all.
 */
class OverlayGrid(
    val area: ViewArea,
    val cellPt: Int,
    val columns: Int,
    val rows: Int,
    /** The lattice's column of the first cell, counted in world pt ÷ cellPt from the world's left edge. */
    val firstColumn: Long,
    /** The lattice's row of the first cell, counted from the world's top edge. */
    val firstRow: Long
)

/** The grid of a view at a cell size (OVL-3, OVL-9). */
fun overlayGrid(area: ViewArea, cellPt: Int): OverlayGrid = TODO("package 19")

/** The state of every cell of a grid, 2 bits a cell: sun, shade or unknown. */
class CellStates(val grid: OverlayGrid, val packed: ByteArray)

/**
 * The cells' states with one sun for all (OVL-3) at the accuracy of OVL-4. Cancellable between
 * rows; [reuse] gives cells of a kept day that may be taken over (OVL-8).
 */
fun computeOverlay(terrain: Terrain, grid: OverlayGrid, sunAtCentre: SunPosition, cancel: Cancel, reuse: CellStates? = null): CellStates =
    TODO("package 19")

/** The state of the cell that holds a position. */
fun cellState(states: CellStates, p: LatLon): SunState = TODO("package 19")
