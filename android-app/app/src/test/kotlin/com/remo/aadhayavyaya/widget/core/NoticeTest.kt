package com.remo.aadhayavyaya.widget.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDateTime
import java.time.ZonedDateTime

class NoticeTest {
    private fun next(now: String) = Reminder.next(ZonedDateTime.parse(now)).toString()

    @Test
    fun `the next evening is today or tomorrow`() {
        assertEquals("2027-01-02T21:00+05:30[Asia/Kolkata]", next("2027-01-02T20:59:59+05:30[Asia/Kolkata]"))
        assertEquals("2027-01-03T21:00+05:30[Asia/Kolkata]", next("2027-01-02T21:00:00+05:30[Asia/Kolkata]"))
        assertEquals("2027-01-01T21:00+05:30[Asia/Kolkata]", next("2026-12-31T23:30:00+05:30[Asia/Kolkata]"))
    }

    @Test
    fun `it reminds once in the evening, and not if something was added`() {
        val evening = LocalDateTime.parse("2027-01-02T21:05:00")
        assertTrue(Reminder.isDue(evening, null, null))
        assertTrue(Reminder.isDue(evening, "2027-01-01", "2027-01-01"))
        assertFalse(Reminder.isDue(evening, "2027-01-02", null))
        assertFalse(Reminder.isDue(evening, null, "2027-01-02"))
    }

    @Test
    fun `it does not come after midnight or in the morning`() {
        assertFalse(Reminder.isDue(LocalDateTime.parse("2027-01-03T00:10:00"), null, null))
        assertFalse(Reminder.isDue(LocalDateTime.parse("2027-01-03T09:00:00"), null, null))
    }

    @Test
    fun `problems`() {
        val day = 24 * 3600 * 1000L
        assertEquals(Problem.DOWN, Problem.of(true, "down", 0, day))
        assertEquals(Problem.DAMAGED, Problem.of(true, "damaged", 0, day))
        assertNull(Problem.of(false, "", 0, 9 * day))
        assertNull(Problem.of(false, "", day, 2 * day))
        assertEquals(Problem.NO_BACKUP, Problem.of(false, "", day, 4 * day))
    }
}
