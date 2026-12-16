package sunshine.core

// Coordinates typed into the search field (FIND-6; design D4.1). Signatures by package 04;
// package 16 writes the body.

// The type of its answer, ParsedCoords, is declared in Coords.kt: ktlint's rule standard:filename
// would name a file that holds one class after the class.

/** The position that [text] names as coordinates in any format of FIND-6, or null when it names none. */
fun parseCoords(text: String): ParsedCoords? = TODO("package 16")
