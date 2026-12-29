package com.remo.aadhayavyaya.widget

import android.app.Activity
import android.content.res.Configuration
import android.graphics.Rect
import android.os.SystemClock
import android.text.InputType
import android.view.View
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
            form("form-1-amount-empty-$theme", Draft("Milk"), EntryActivity.AMOUNT, theme)
            form("form-2-note-filled-$theme", FILLED, EntryActivity.NOTE, theme)
            form("form-3-other-$theme", Draft("Others", null, "500"), EntryActivity.OTHER, theme)
        }
    }

    @Test
    fun picturesWithLargeText() {
        connect()
        form("form-4-large-text", FILLED, EntryActivity.AMOUNT, font = 1.5f)
        form("form-5-large-text-other", Draft("Others", "Birthday gift", "9999999.99", "For the party"), EntryActivity.OTHER, font = 1.5f)
    }

    /** Little room above the keyboard: the field that is being typed in and the buttons have to be in view. */
    @Test
    fun sideways() {
        connect()
        try {
            turn(landscape = true)
            form("form-6-sideways-amount", Draft("Milk"), EntryActivity.AMOUNT, sideways = true)
            form("form-7-sideways-other", Draft("Others", "Birthday gift", "500"), EntryActivity.OTHER, "dark".takeIf { it in themes } ?: "light", sideways = true)
            form("form-8-sideways-large-text", FILLED, EntryActivity.AMOUNT, font = 1.5f, sideways = true)
        } finally {
            turn(landscape = false)
        }
    }

    @Test
    fun typedTextStaysWhenThePhoneIsTurned() {
        connect()
        fill(Draft("Milk"))
        val home = open<WidgetHostActivity>()
        val upright = open<EntryActivity>(action = EntryActivity.AMOUNT)
        upright.type(R.id.entry_amount, "77")
        turn(landscape = true)
        waitFor("it is turned") { upright.isDestroyed || sideways(upright) }
        val turned = waitForScreen(EntryActivity::class.java)
        waitFor("the amount is there") { sideways(turned) && turned.text(R.id.entry_amount) == "77" }
        assertFalse(home.isFinishing)
        assertTrue(store.queue.all().isEmpty())
    }

    private fun sideways(screen: Activity) = screen.resources.configuration.orientation == Configuration.ORIENTATION_LANDSCAPE

    private fun form(name: String, draft: Draft, field: String, theme: String = "light", font: Float = 1f, sideways: Boolean = false) {
        fill(draft)
        if (sideways) {
            // The form turns only if the screen behind it does. Many launchers stay upright, and then the form does too.
            val home = open<WidgetHostActivity>(theme, font = font)
            waitFor("the phone is turned") { home.isDestroyed || sideways(home) }
        }
        val form = open<EntryActivity>(theme, field, font)
        waitForKeyboard()
        waitFor("the form is as the phone is held") { sideways(form) == sideways }
        picture(name, screen())
        onMain {
            val focused = form.currentFocus ?: throw AssertionError("$name: no field has the focus")
            assertTrue("$name: the field is not in view", wholeInView(focused))
            assertTrue("$name: Done is not in view", wholeInView(form.findViewById(R.id.entry_done)))
            if (draft.ready(store.categories)) assertTrue("$name: Save is not in view", wholeInView(form.findViewById(R.id.entry_save)))
        }
        closeScreens()
    }

    private fun wholeInView(view: View): Boolean {
        val seen = Rect()
        return view.getLocalVisibleRect(seen) && seen.height() >= view.height * 0.9 && seen.width() == view.width
    }

    private fun waitForKeyboard() {
        repeat(40) {
            if ("mInputShown=true" in shell("dumpsys input_method")) return
            SystemClock.sleep(250)
        }
        throw AssertionError("The keyboard did not open by itself")
    }

    private companion object {
        val FILLED = Draft("Petrol", "Bike", "1250.5", "Full tank")
    }
}
