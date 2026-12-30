package com.remo.aadhayavyaya.widget

import android.app.Activity
import android.app.Instrumentation
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.os.SystemClock
import android.view.ViewGroup
import android.webkit.WebView
import com.remo.aadhayavyaya.widget.core.Draft
import com.remo.aadhayavyaya.widget.core.WidgetSize
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** The widget in a real AppWidgetHost, tapped as a launcher passes a tap on. */
class WidgetTest : PhoneTest() {
    private fun widget(size: WidgetSize = WidgetSize.LARGE, theme: String = "light", font: Float = 1f) =
        HostedWidget(this, open<WidgetHostActivity>(theme, font = font), size)

    // Pictures: all four sizes of one state on one sheet, with checks on the way

    @Test
    fun picturesNotConnected() {
        for (theme in themes) {
            val widget = widget(WidgetSize.SMALL, theme)
            sheet("widget-connect-$theme", widget) { widget.shows(R.id.connect_button) }
            widget.remove()
        }
    }

    @Test
    fun picturesConnected() {
        connect()
        val states = listOf(
            "1-start" to Draft(),
            "2-bills" to Draft("Bills"),
            "3-petrol-bike" to Draft("Petrol", "Bike"),
            "4-others-typed" to Draft("Others", "Birthday gift", "99999.99", "For the party on Sunday"),
            "5-ready" to Draft("Milk", null, "1250.5", "Two packets"),
        )
        for (theme in themes) {
            val widget = widget(WidgetSize.SMALL, theme)
            for ((name, draft) in states) {
                fill(draft)
                sheet("widget-$name-$theme", widget) {
                    widget.shows(if (draft.showsSubs(store.categories)) R.id.subs else R.id.cats) &&
                        widget.text(R.id.amount_text)!!.filter { it.isDigit() } == draft.amount.filter { it.isDigit() }
                }
            }
            widget.remove()
        }
    }

    @Test
    fun picturesWithLargeText() {
        connect()
        val widget = widget(WidgetSize.SMALL, font = 1.5f)
        fill(Draft("Bills", "Electricity", "1250.5", "Two packets"))
        sheet("widget-7-large-text-bills", widget) { widget.shows(R.id.subs) }
        fill(Draft("Milk", null, "45"))
        widget.tap(R.id.save)
        sheet("widget-7-large-text-saved", widget) { widget.shows(R.id.saved_text) }
    }

    @Test
    fun picturesSavedOffline() {
        connect()
        for (theme in themes) {
            fill(Draft("Milk", null, "45"))
            val widget = widget(WidgetSize.SMALL, theme)
            widget.tap(R.id.save)
            sheet("widget-6-saved-offline-$theme", widget) { widget.shows(R.id.saved_text) }
            widget.remove()
        }
    }

    @Test
    fun picturesOfANewVersion() {
        connect()
        val server = startServer().apply { newest = 9_999 }
        store.askForUpdate()
        server.close()
        for (theme in themes) {
            fill(Draft("Milk", null, "45"))
            val widget = widget(WidgetSize.SMALL, theme)
            sheet("widget-8-new-version-$theme", widget) { widget.shows(R.id.new_version) && widget.shows(R.id.status) && widget.shows(R.id.save_text) }
            widget.remove()
        }
        val widget = widget(WidgetSize.WIDE)
        widget.tap(R.id.new_version)
        waitForScreen(UpdateActivity::class.java)
    }

    private fun sheet(name: String, widget: HostedWidget, ready: () -> Boolean) {
        val pictures = WidgetSize.entries.associateWith { size ->
            widget.resize(size)
            // The connect screens have the same parts in every size, so there is nothing to wait for.
            if (store.uid == null) SystemClock.sleep(1_000) else waitFor("$name: the layout for $size") { widget.hasLayoutOf(size) }
            waitFor("$name in $size") { ready() }
            widget.checkNoError()
            widget.picture()
        }
        val gap = 24
        val left = pictures.getValue(WidgetSize.TALL).width + 2 * gap
        val top = pictures.getValue(WidgetSize.WIDE).height + 2 * gap
        val large = pictures.getValue(WidgetSize.LARGE)
        val sheet = Bitmap.createBitmap(left + large.width + gap, top + large.height + gap, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(sheet)
        canvas.drawColor(Color.GRAY)
        for ((size, picture) in pictures) {
            val x = if (size == WidgetSize.WIDE || size == WidgetSize.LARGE) left else gap
            val y = if (size == WidgetSize.TALL || size == WidgetSize.LARGE) top else gap
            canvas.drawBitmap(picture, x.toFloat(), y.toFloat(), null)
        }
        picture(name, sheet, 0.5f)
    }

    // Taps

    @Test
    fun wholeExpenseInSmall() = wholeExpense(WidgetSize.SMALL)

    @Test
    fun wholeExpenseInWide() = wholeExpense(WidgetSize.WIDE)

    @Test
    fun wholeExpenseInTall() = wholeExpense(WidgetSize.TALL)

    @Test
    fun wholeExpenseInLarge() = wholeExpense(WidgetSize.LARGE)

    /** Offline, from the first tap to the queue. */
    private fun wholeExpense(size: WidgetSize) {
        connect()
        val widget = widget(size)
        waitFor("the layout for $size") { widget.hasLayoutOf(size) }

        widget.tap(R.id.cat_6)
        waitFor("Petrol shows its subcategories") { store.draft.category == "Petrol" && widget.shows(R.id.subs) && !widget.shows(R.id.cats) }
        widget.tapSub("Scooty")
        waitFor("Scooty is picked") { store.draft.sub == "Scooty" }
        widget.tap(R.id.box_category)
        waitFor("back to all categories") { store.draft.category == null && widget.shows(R.id.cats) }
        widget.tap(R.id.cat_0)
        waitFor("Milk is picked") { store.draft.category == "Milk" }

        widget.tap(R.id.save)
        SystemClock.sleep(500)
        assertTrue("Saved without an amount", store.queue.all().isEmpty())

        widget.tap(R.id.box_amount)
        val form = waitForScreen(EntryActivity::class.java)
        form.type(R.id.entry_amount, "1250.5")
        form.back()
        widget.waitForText(R.id.amount_text, "₹1,250.5")

        widget.tap(R.id.save)
        waitFor("it is in the queue") { store.queue.all().size == 1 }
        widget.waitForText(R.id.saved_text, app.getString(R.string.saved, "₹1,250.5"))
        assertTrue("something about the connection", onMain { listOf(R.id.status, R.id.status_text, R.id.waiting_text).none { widget.shows(it) } })
        with(store.queue.all().single()) {
            assertEquals("Milk", category)
            assertEquals("1250.5", amount)
            assertEquals(FakeServer.UID, uid)
        }
        // A second tap must not save it twice.
        widget.tap(R.id.save)
        SystemClock.sleep(500)
        assertEquals(1, store.queue.all().size)
        widget.checkNoError()
    }

    @Test
    fun billsHaveMorePages() {
        connect()
        val widget = widget(WidgetSize.SMALL)
        widget.tap(R.id.cat_7)
        waitFor("the first page") { widget.sub("Phone Bill") != null && widget.sub("Cable") == null }
        widget.tapSub(app.getString(R.string.more))
        waitFor("the second page") { widget.sub("Phone Bill") == null && widget.sub("Cable") != null }
    }

    @Test
    fun noteAndOtherOpenTheForm() {
        connect()
        val widget = widget()
        widget.tap(R.id.box_note)
        waitForScreen(EntryActivity::class.java).run {
            type(R.id.entry_note, "milkman")
            back()
        }
        waitFor("the note is kept") { store.draft.note.equals("milkman", ignoreCase = true) }

        widget.tap(R.id.cat_8)
        widget.tapSub("Other")
        waitForScreen(EntryActivity::class.java).run {
            waitFor("it asks for a name") { shows(R.id.entry_other) }
            type(R.id.entry_other, "gift")
            back()
        }
        waitFor("the typed name is in the widget") { widget.sub("gift") != null }
    }

    /** Also in the frame around the tiles. The app itself stays closed. */
    @Test
    fun aTapBesideTheTilesOpensTheForm() {
        connect()
        val widget = widget()
        waitFor("the form in the widget, connected: ${store.uid}") { widget.shows(R.id.box_amount) }
        widget.tap(android.R.id.background)
        waitForScreen(EntryActivity::class.java).back()
        waitForScreen(WidgetHostActivity::class.java)
    }

    @Test
    fun savedExpenseIsSentOnce() {
        val server = startServer()
        connect()
        fill(Draft("Petrol", "Bike", "300", "Full tank"))
        val widget = widget()
        widget.tap(R.id.save)
        waitFor("it is sent", 60) { server.expenses.isNotEmpty() && store.queue.all().isEmpty() }
        waitFor("nothing waits") { !widget.shows(R.id.waiting_text) }
        val sent = server.expenses.single()
        assertTrue(sent.path, sent.path.startsWith("/widget-api/expense/${FakeServer.UID}/"))
        assertEquals("Petrol", sent.body.getString("category"))
        assertEquals("Bike", sent.body.getString("subCategory"))
        assertEquals("Full tank", sent.body.getString("description"))
        assertEquals(300, sent.body.getInt("amount"))
    }

    @Test
    fun connectOpensTheLogin() {
        startServer(connected = false)
        val browser = Instrumentation.ActivityMonitor(
            IntentFilter(Intent.ACTION_VIEW).apply { addDataScheme("http"); addCategory(Intent.CATEGORY_BROWSABLE) },
            Instrumentation.ActivityResult(Activity.RESULT_OK, null), true,
        )
        instrumentation.addMonitor(browser)
        try {
            val widget = widget()
            widget.waitForText(R.id.connect_button, app.getString(R.string.connect))
            widget.tap(android.R.id.background) // the whole widget, so also the button
            val screen = waitForScreen(AppActivity::class.java)
            val page = { screen.findViewById<ViewGroup>(R.id.page).getChildAt(0) as WebView? }
            waitFor("the app has the login, or cannot show it") { page()?.url == store.loginUrl || screen.shows(R.id.problem) }
            if (onMain { page() } != null) {
                assertEquals("no browser is asked", 0, browser.hits)
                return
            }
            // With a web view that is too old, the browser still does it.
            screen.tap(R.id.problem_browser)
            waitFor("the browser is asked for the login") { browser.hits == 1 }
        } finally {
            instrumentation.removeMonitor(browser)
        }
    }

    @Test
    fun newLoginChangesTheWidget() {
        val server = startServer()
        val widget = widget()
        waitFor("not connected") { widget.shows(R.id.connect_button) }
        store.sender.run(check = true)
        WidgetViews.updateAll(app)
        waitFor("the logo") { widget.shows(R.id.logo) }
        widget.tap(android.R.id.background)
        waitFor("the form") { widget.shows(R.id.box_amount) }
        server.connected = false // the key was revoked
        store.sender.run(check = true)
        WidgetViews.updateAll(app)
        waitFor("only Connect") { widget.shows(R.id.connect_button) && !widget.shows(R.id.box_amount) }
        widget.checkNoError()
    }
}
