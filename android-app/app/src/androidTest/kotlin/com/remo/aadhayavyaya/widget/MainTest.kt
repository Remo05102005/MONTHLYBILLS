package com.remo.aadhayavyaya.widget

import com.remo.aadhayavyaya.widget.core.Draft
import org.junit.Assert.assertEquals
import org.junit.Test

/** The app itself. */
class MainTest : PhoneTest() {
    @Test
    fun notConnected() {
        startServer(connected = false)
        for (theme in themes) {
            val main = open<MainActivity>(theme)
            waitFor("Connect is there") { main.text(R.id.status) == app.getString(R.string.not_connected) && main.shows(R.id.connect) }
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
            waitFor("the check finds the login") { main.text(R.id.status) == app.getString(R.string.connected) && !main.shows(R.id.connect) }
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
            picture("app-3-offline-$theme", screen())
            closeScreens()
        }
        assertEquals(1, store.queue.all().size)
    }
}
