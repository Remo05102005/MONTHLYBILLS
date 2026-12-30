package com.remo.aadhayavyaya.widget.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class LinkTest {
    private val site = "https://aadhayavyaya.netlify.app"
    private fun check(expected: Link, vararg addresses: String) = addresses.forEach { assertEquals(it, expected, Link.of(it, site)) }

    @Test
    fun pagesOfTheWebAppStayInside() = check(
        Link.INSIDE, site, "$site/", "$site/weight?a=1", "$site/connect-widget?from=app#abc", "HTTPS://AADHAYAVYAYA.netlify.app:443/x",
        "$site/shared-conversation?text=a b|c", "$site/a b",
    )

    @Test
    fun othersGoToOtherApps() = check(
        Link.OUTSIDE, "https://example.com", "http://aadhayavyaya.netlify.app/", "$site.evil.com/", "https://aadhayavyaya.netlify.app@evil.com/",
        "https://evil.com/?x=$site", "mailto:a@b.c", "tel:123", "upi://pay?pa=x", "$site:8443/", "https://evil.com\\@aadhayavyaya.netlify.app/",
    )

    @Test
    fun thePartsOfTheAppItself() {
        check(Link.HOME, "aadhayavyaya://connected", "intent://connected#Intent;scheme=aadhayavyaya;package=com.remo.aadhayavyaya.widget;end")
        check(Link.WIDGET_SETTINGS, "aadhayavyaya://widget")
        check(Link.ADD_WIDGET, "aadhayavyaya://add-widget")
        check(Link.UPDATE, "aadhayavyaya://update", "$site/download/aadhayavyaya-widget.apk")
    }

    @Test
    fun nothingElseIsOpened() = check(
        Link.REFUSED, "", "nonsense", "javascript:alert(1)", "file:///data/data/x", "content://x/y", "data:text/html,x", "about:blank",
        "intent://evil#Intent;scheme=https;package=com.evil;end", "intent://connected#Intent;component=com.evil/.A;end", "aadhayavyaya://other", "blob:$site/1",
    )

    @Test
    fun namesOfFiles() {
        assertEquals("Report 2026.pdf", safeFileName("Report 2026.pdf"))
        assertEquals("_.._etc_passwd", safeFileName("/../etc/passwd"))
        assertEquals("file", safeFileName(" .. "))
        assertEquals("खर्च.pdf", safeFileName("खर्च.pdf"))
        val long = safeFileName("a".repeat(300) + ".json")
        assertTrue(long, long.length == 100 && long.endsWith("a.json"))
    }
}
