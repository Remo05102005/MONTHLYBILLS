package com.remo.aadhayavyaya.widget.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.io.IOException

class SavingTest {
    @get:Rule
    val folder = TemporaryFolder()

    private val expense = Expense("w1", "12_2026", "u1", "Milk", null, null, "45", "2026-12-29T10:00:00.000Z")
    private val typed = Draft(category = "Milk", amount = "45")
    private lateinit var file: File

    /** What is on the phone's storage. [full]: nothing more can be written. */
    private class Kept(var draft: Draft, var saving: String? = null, var full: Boolean = false) : Form {
        override val begun get() = saving
        override fun begin(id: String) = (!full).also { if (it) saving = id }
        override fun finish(next: Draft) {
            if (full) return
            draft = next
            saving = null
        }
    }

    @Before
    fun setUp() {
        file = File(folder.root, "queue")
    }

    @Test
    fun `saves once and empties the form`() {
        val form = Kept(typed)
        Saving.save(expense, ExpenseQueue(file), form)
        assertEquals(Draft(saved = "₹45"), form.draft)
        assertNull(form.begun)
        assertEquals(listOf(expense), ExpenseQueue(file).all())
    }

    @Test
    fun `a phone that dies between the queue and the form does not offer the same expense again`() {
        // In the queue, but the form was not emptied any more.
        val form = Kept(typed, saving = "w1")
        ExpenseQueue(file).add(expense)
        Saving.recover(ExpenseQueue(file), form)
        assertEquals(Draft(), form.draft)
        assertNull(form.begun)
    }

    @Test
    fun `a phone that dies before the queue keeps the form`() {
        val form = Kept(typed, saving = "w1")
        Saving.recover(ExpenseQueue(file), form)
        assertEquals(typed, form.draft)
    }

    @Test
    fun `a full storage saves nothing and keeps the form`() {
        val form = Kept(typed, full = true)
        val queue = ExpenseQueue(file)
        val error = runCatching { Saving.save(expense, queue, form) }.exceptionOrNull()
        assertTrue("$error", error is IOException)
        assertTrue(queue.all().isEmpty())
        assertEquals(typed, form.draft)
    }
}
