package sunshine.harness.ui

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Test

/** Step 111's comparison: addresses as the URL standard (WHATWG) writes them out after parsing. */
class AddressTest {
    private fun same(a: String, b: String) = assertEquals(Address.serialize(a), Address.serialize(b))

    @Test
    fun anEmptyPathOfASpecialSchemeIsASlash() {
        assertEquals("https://opentopomap.org/", Address.serialize("https://opentopomap.org"))
        same("https://opentopomap.org", "https://opentopomap.org/")
    }

    @Test
    fun theSchemeAndTheHostAreLowerCaseAndTheDefaultPortIsLeftOut() {
        assertEquals("https://opentopomap.org/", Address.serialize("HTTPS://OpenTopoMap.org:443"))
        assertEquals("http://example.org/", Address.serialize("http://example.org:80/"))
        assertEquals("https://example.org:8443/a", Address.serialize("https://example.org:8443/a"))
    }

    @Test
    fun dotSegmentsAreResolved() {
        assertEquals("https://example.org/a/c", Address.serialize("https://example.org/a/./b/../c"))
        assertEquals("https://example.org/", Address.serialize("https://example.org/a/.."))
        assertEquals("https://example.org/a/", Address.serialize("https://example.org/a/."))
    }

    @Test
    fun charactersOutsideTheSetsArePercentEncoded() {
        assertEquals("https://example.org/a%20b?q=x%20y#f%20g", Address.serialize("https://example.org/a b?q=x y#f g"))
        assertEquals("https://example.org/%C3%A4", Address.serialize("https://example.org/ä"))
        assertEquals("https://example.org/?a=%27b%27", Address.serialize("https://example.org/?a='b'"))
        assertEquals("https://example.org/a%25", Address.serialize("https://example.org/a%25"))
    }

    @Test
    fun nothingElseIsNormalised() {
        assertNotEquals(Address.serialize("https://example.org/a"), Address.serialize("https://example.org/a/"))
        assertNotEquals(Address.serialize("https://example.org/A"), Address.serialize("https://example.org/a"))
        assertNotEquals(Address.serialize("https://example.org/?b=1&a=2"), Address.serialize("https://example.org/?a=2&b=1"))
        assertEquals("mailto:Someone@Example.org", Address.serialize("MAILTO:Someone@Example.org"))
    }
}
