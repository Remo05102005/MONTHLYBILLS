package com.remo.aadhayavyaya.widget.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class UpdateTest {
    @Test
    fun `reads the version file`() {
        assertEquals(Update(3, "1.2"), Update.read("""{"versionCode":3,"versionName":"1.2"}""" + "\n"))
    }

    @Test
    fun `anything else is no version`() {
        val bad = listOf(
            "", "null", "<!doctype html><html></html>", "[]", "{}", """{"versionCode":3}""", """{"versionName":"1.2"}""",
            """{"versionCode":0,"versionName":"1.2"}""", """{"versionCode":3,"versionName":" "}""",
            """{"versionCode":3,"versionName":"${"9".repeat(40)}"}""",
        )
        for (text in bad) assertNull(text, Update.read(text))
    }

    @Test
    fun `only a higher number is news`() {
        assertEquals("1.2", Update(3, "1.2").nameIfNewerThan(2))
        assertNull(Update(3, "1.2").nameIfNewerThan(3))
        assertNull(Update(3, "1.2").nameIfNewerThan(4))
    }
}
