package com.remo.aadhayavyaya.widget

import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.SystemClock
import android.view.View
import com.remo.aadhayavyaya.widget.core.Draft
import com.remo.aadhayavyaya.widget.core.WidgetSize
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** The widget until the first tap: a large moving logo and the small status, and nothing else. */
class LogoTest : PhoneTest() {
    @After
    fun normal() {
        Store.open = Store.OPEN
        shell("settings put global animator_duration_scale 1")
    }

    @Test
    fun onlyTheLogoAndTheStatusInEverySize() {
        for (theme in themes) for (size in WidgetSize.entries) {
            val widget = logo(size, theme)
            onMain {
                for (id in listOf(R.id.save, R.id.box_amount, R.id.box_category, R.id.box_note, R.id.cats, R.id.new_version)) assertFalse(widget.shows(id))
                assertTrue(widget.shows(R.id.status_online))
                val whole = widget.part(android.R.id.background) { it.width to it.height }!!
                val side = widget.part(R.id.logo) { minOf(it.width, it.height) }!!
                assertTrue("$size: the logo is small: $side in $whole", side > minOf(whole.first, whole.second) * 0.7)
                val below = widget.part(R.id.status) { it.top + (it.parent as View).top }!!
                assertTrue("$size: the status is not below the logo", below >= widget.part(R.id.logo) { it.bottom }!!)
            }
            picture("logo-1-${size.name.lowercase()}-$theme", widget.picture())
            widget.checkNoError()
            widget.remove()
        }
    }

    /** One round takes 12 seconds. */
    @Test
    fun itMovesAllTheTime() {
        val widget = logo(WidgetSize.WIDE)
        // The first background work loads the widget anew once, see StatusTest. For a moment there is no logo then.
        SystemClock.sleep(15_000)
        waitFor("the logo") { widget.shows(R.id.logo) }
        val start = SystemClock.uptimeMillis()
        val frames = List(14) { i ->
            val wait = start + i * 900 - SystemClock.uptimeMillis()
            widget.picture(R.id.logo, settle = wait.coerceAtLeast(0))
        }
        val sheet = Bitmap.createBitmap(7 * (frames[0].width + 12), 2 * (frames[0].height + 12), Bitmap.Config.ARGB_8888)
        val canvas = Canvas(sheet)
        frames.forEachIndexed { i, f -> canvas.drawBitmap(f, i % 7 * (f.width + 12f), i / 7 * (f.height + 12f), null) }
        picture("logo-2-round", sheet, 0.35f)
        val different = frames.zipWithNext { a, b -> !a.sameAs(b) }
        assertTrue("it stands still: $different", different.count { it } >= 9)
    }

    /** The logo is whole where animations are switched off, and the tap works all the same. */
    @Test
    fun withoutAnimations() {
        shell("settings put global animator_duration_scale 0")
        SystemClock.sleep(1_000)
        val widget = logo(WidgetSize.LARGE)
        picture("logo-3-no-animations", widget.picture())
        assertTrue(widget.picture(R.id.logo).sameAs(widget.picture(R.id.logo)))
        widget.tap(android.R.id.background)
        waitFor("the form") { widget.shows(R.id.save) }
    }

    /** Everything is there with one tap, with what was typed before, and the server is asked once. No screen opens. */
    @Test
    fun theFirstTapShowsAll() {
        val server = startServer()
        val draft = Draft("Petrol", "Bike", "300", "Full tank")
        for (size in WidgetSize.entries) {
            val widget = logo(size, draft = draft)
            val asked = server.accountRequests.get()
            widget.tap(android.R.id.background)
            waitFor("$size: the form") { widget.hasLayoutOf(size) && widget.shows(R.id.save) && widget.shows(R.id.box_amount) && !widget.shows(R.id.logo) }
            assertEquals(draft, store.draft)
            waitFor("$size: the server was asked") { server.accountRequests.get() == asked + 1 }
            waitFor("$size: the answer is told") { store.status.fresh(System.currentTimeMillis()) }
            assertTrue("a screen opened", onMain { widget.home.hasWindowFocus() })
            assertTrue("the tap saved something", store.queue.all().isEmpty() && server.expenses.isEmpty())
            waitFor("the answer is no longer new") { !store.status.fresh(System.currentTimeMillis()) }
            widget.checkNoError()
            widget.remove()
        }
    }

    /** A tap on the small status does the same as one on the logo. */
    @Test
    fun aTapOnTheStatusShowsAll() {
        val widget = logo(WidgetSize.SMALL)
        widget.tap(R.id.status)
        waitFor("the form") { widget.shows(R.id.save) }
        SystemClock.sleep(1_000)
        assertTrue("a screen opened", onMain { widget.home.hasWindowFocus() })
    }

    /** By itself, without another drawing. What was typed and what waits stay. */
    @Test
    fun theLogoComesBack() {
        Store.open = 6_000
        val widget = logo(WidgetSize.LARGE, draft = Draft("Milk", null, "45", "Two packets"))
        widget.tap(android.R.id.background)
        waitFor("the form") { widget.shows(R.id.save) }
        widget.tap(R.id.save)
        waitFor("it is in the queue") { store.queue.all().size == 1 }
        widget.tap(R.id.cat_6)
        waitFor("Petrol is picked") { store.draft.category == "Petrol" }
        waitFor("the logo is back", 60) { widget.shows(R.id.logo) && !widget.shows(R.id.save) }
        assertEquals("Petrol", store.draft.category)
        assertEquals(1, store.queue.all().size)
        waitFor("the status says that it waits, or why") { !widget.shows(R.id.status_online) }
        picture("logo-4-waiting", widget.picture())
        widget.tap(android.R.id.background)
        waitFor("the same form again") { widget.shows(R.id.subs) }
        widget.checkNoError()
    }

    /** A check is still running when Save is tapped: its answer is not shown, and the logo comes back soon. */
    @Test
    fun saveIsQuiet() {
        Store.open = Store.OPEN
        val server = startServer().apply { delay = 3_000 }
        val widget = logo(WidgetSize.LARGE, draft = Draft("Milk", null, "45", "Two packets"))
        widget.tap(android.R.id.background)
        waitFor("the check runs") { store.status.checking(System.currentTimeMillis()) && widget.shows(R.id.save_text) }
        widget.tap(R.id.save)
        val saved = SystemClock.uptimeMillis()
        waitFor("Saved") { widget.shows(R.id.saved_text) }
        picture("logo-5-saved", widget.picture(settle = 1_200))
        while (onMain { !widget.shows(R.id.logo) }) {
            onMain {
                if (!widget.shows(R.id.logo)) for (id in listOf(R.id.status, R.id.status_text, R.id.waiting_text)) assertFalse(widget.shows(id))
            }
            assertTrue("the logo does not come back", SystemClock.uptimeMillis() - saved < 25_000)
            SystemClock.sleep(100)
        }
        assertTrue("the logo came too early", SystemClock.uptimeMillis() - saved > 8_000)
        waitFor("it is sent once", 60) { server.expenses.size == 1 && store.queue.all().isEmpty() }
        widget.checkNoError()
    }

    /** While the small form is open, the widget behind it stays. */
    @Test
    fun theLogoWaitsForTheSmallForm() {
        Store.open = 3_000
        val widget = logo(WidgetSize.LARGE)
        widget.tap(android.R.id.background)
        waitFor("the form") { widget.shows(R.id.box_amount) }
        widget.tap(R.id.box_amount)
        val form = waitForScreen(EntryActivity::class.java)
        SystemClock.sleep(8_000)
        assertTrue(onMain { widget.shows(R.id.box_amount) })
        onMain { form.finish() }
        waitFor("the logo is back", 40) { widget.shows(R.id.logo) }
    }

    /** The time goes on from the last tap, and a clock that was set back does not hold the form open. */
    @Test
    fun howLongTheFormStays() {
        connect()
        assertTrue(store.openFor in Store.open - 5_000..Store.open)
        val prefs = app.getSharedPreferences("widget", 0)
        prefs.edit().putLong("openedAt", System.currentTimeMillis() + 10_000).commit()
        assertEquals(0, store.openFor)
        prefs.edit().putLong("openedAt", System.currentTimeMillis() - Store.open - 1).commit()
        assertEquals(0, store.openFor)
    }

    private fun logo(size: WidgetSize, theme: String = "light", draft: Draft = Draft()): HostedWidget {
        connect()
        app.getSharedPreferences("widget", 0).edit().remove("openedAt").commit()
        fill(draft)
        val widget = HostedWidget(this, open<WidgetHostActivity>(theme), size)
        waitFor("the logo in $size") { widget.shows(R.id.logo) }
        return widget
    }
}
