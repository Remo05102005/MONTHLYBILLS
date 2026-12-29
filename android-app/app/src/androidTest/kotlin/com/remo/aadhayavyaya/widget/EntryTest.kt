package com.remo.aadhayavyaya.widget

import android.text.InputType
import android.widget.EditText
import com.remo.aadhayavyaya.widget.core.Draft
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** The small form over the Home screen. No server: everything stays in the queue. */
class EntryTest : PhoneTest() {
    @Test
    fun amountTakesOnlyNumbersAndSaves() {
        connect()
        fill(Draft("Milk"))
        val form = open<EntryActivity>(action = EntryActivity.AMOUNT)
        onMain {
            val type = form.findViewById<EditText>(R.id.entry_amount).inputType
            assertEquals(InputType.TYPE_CLASS_NUMBER, type and InputType.TYPE_MASK_CLASS)
            assertTrue(type and InputType.TYPE_NUMBER_FLAG_DECIMAL != 0)
            assertTrue("Amount has no focus", form.findViewById<EditText>(R.id.entry_amount).isFocused)
            assertFalse("Save without an amount", form.shows(R.id.entry_save))
        }
        form.type(R.id.entry_amount, "4a5.505")
        waitFor("only the number is taken") { form.text(R.id.entry_amount) == "45.50" }
        form.tap(R.id.entry_save)
        waitFor("it is in the queue, and the form is closed") { store.queue.all().size == 1 && form.isFinishing }
        assertEquals("45.5", store.queue.all().single().amount)
        assertEquals("the form is empty again", "", store.draft.amount)
    }

    @Test
    fun otherTakesAName() {
        connect()
        fill(Draft("Others"))
        val form = open<EntryActivity>(action = EntryActivity.OTHER)
        waitFor("it asks for a name") { form.shows(R.id.entry_other) }
        form.type(R.id.entry_amount, "20")
        assertFalse("Save without a name", onMain { form.shows(R.id.entry_save) })
        form.type(R.id.entry_other, "Gift")
        form.tap(R.id.entry_save)
        waitFor("it is in the queue") { store.queue.all().size == 1 }
        with(store.queue.all().single()) {
            assertEquals("Others", category)
            assertEquals("gift", sub?.lowercase())
            assertEquals("20", amount)
        }
    }

    @Test
    fun typedTextStaysAfterBack() {
        connect()
        fill(Draft("Milk"))
        open<EntryActivity>(action = EntryActivity.AMOUNT).run {
            type(R.id.entry_amount, "77")
            type(R.id.entry_note, "two")
            back()
        }
        waitFor("it is kept") { store.draft.amount == "77" && store.draft.note.equals("two", ignoreCase = true) }
        assertTrue(store.queue.all().isEmpty())
        val again = open<EntryActivity>(action = EntryActivity.NOTE)
        waitFor("it is there again") { again.text(R.id.entry_amount) == "77" && again.text(R.id.entry_note).equals("two", ignoreCase = true) }
    }

    @Test
    fun pictures() {
        connect()
        for (theme in themes) {
            fill(Draft("Milk"))
            open<EntryActivity>(theme, EntryActivity.AMOUNT)
            picture("form-1-amount-empty-$theme", screen())
            closeScreens()
            fill(Draft("Petrol", "Bike", "1250.5", "Full tank"))
            open<EntryActivity>(theme, EntryActivity.NOTE)
            picture("form-2-note-filled-$theme", screen())
            closeScreens()
            fill(Draft("Others", null, "500"))
            open<EntryActivity>(theme, EntryActivity.OTHER)
            picture("form-3-other-$theme", screen())
            closeScreens()
        }
    }
}
