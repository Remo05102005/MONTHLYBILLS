package com.remo.aadhayavyaya.widget

import com.remo.aadhayavyaya.widget.core.Account
import com.remo.aadhayavyaya.widget.core.Categories
import com.remo.aadhayavyaya.widget.core.Draft
import com.remo.aadhayavyaya.widget.core.Expense
import org.junit.Assert.assertEquals
import org.junit.Test

/** The app itself. */
class MainTest : PhoneTest() {
    @Test
    fun notConnected() {
        startServer(connected = false)
        for (theme in themes) {
            val main = open<MainActivity>(theme)
            waitFor("Connect is there") { main.text(R.id.status) == app.getString(R.string.not_connected) && main.shows(R.id.connect) && !main.shows(R.id.checked) }
            picture("app-1-not-connected-$theme", screen())
            closeScreens()
        }
    }

    @Test
    fun connected() {
        startServer()
        for (theme in themes) {
            empty()
            val main = open<MainActivity>(theme)
            waitFor("the check finds the login") { main.text(R.id.status) == app.getString(R.string.connected) && !main.shows(R.id.connect) && main.says(R.id.checked, R.string.last_checked, app.getString(R.string.just_now)) }
            assertEquals(FakeServer.UID, store.uid)
            picture("app-2-connected-$theme", screen())
            closeScreens()
        }
    }

    @Test
    fun offlineItSaysWhatWaits() {
        connect()
        fill(Draft("Milk", null, "45"))
        onMain { TapReceiver.save(app) }
        for (theme in themes) {
            val main = open<MainActivity>(theme)
            waitFor("1 waits") { main.text(R.id.waiting) == app.resources.getQuantityString(R.plurals.waiting_long, 1, 1) }
            waitFor("it says that there is no answer") { main.text(R.id.checked).startsWith(app.getString(R.string.no_answer)) }
            picture("app-3-offline-$theme", screen())
            closeScreens()
        }
        assertEquals(1, store.queue.all().size)
    }

    /** Every line that the screen can have at the same time. */
    @Test
    fun everythingAtOnce() {
        val server = startServer().apply { newest = 9_999 }
        store.askForUpdate()
        server.close()
        fun save(uid: String, draft: Draft) = onMain {
            store.connected(Account(uid, Categories.BUILT_IN))
            store.draft = draft
            store.save()
        }
        save("somebody-else", Draft("Eggs", null, "60"))
        save(FakeServer.UID, Draft("Petrol", "Bike", "300"))
        repeat(Expense.MAX_REFUSALS) { store.queue.countRefusal(store.queue.all().last().id) }
        save(FakeServer.UID, Draft("Milk", null, "45"))
        for (theme in themes) {
            val main = open<MainActivity>(theme)
            waitForAll(main)
            picture("app-5-everything-$theme", screen())
            closeScreens()
        }
        val main = open<MainActivity>(font = 1.5f)
        waitForAll(main)
        picture("app-6-large-text", screen())
        main.tap(R.id.refused)
        waitFor("the list opens over it") { !main.hasWindowFocus() }
        picture("app-7-large-text-not-accepted", screen())
        assertEquals(3, store.queue.all().size)
    }

    private fun waitForAll(main: MainActivity) = waitFor("all lines are there") {
        listOf(R.id.waiting, R.id.refused, R.id.others, R.id.update).all { main.shows(it) } &&
            main.text(R.id.checked).startsWith(app.getString(R.string.no_answer))
    }

    private fun MainActivity.says(id: Int, text: Int, vararg with: Any) = text(id) == app.getString(text, *with)
}
