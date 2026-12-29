package com.remo.aadhayavyaya.widget.core

import org.json.JSONException
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.UnknownHostException
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

/** What one look at the server found. */
sealed interface Ping {
    /** The server knows the key. It took [millis] to say so. */
    data class Online(val account: Account, val millis: Int) : Ping

    /** The key is no longer valid: only the login helps. */
    data object NotConnected : Ping

    data object NoInternet : Ping

    /** The phone has internet, but the server gives no answer or a wrong one. */
    data object ServerProblem : Ping
}

/**
 * Asks the server for the account of the key, as a person who waits for it wants it: with short limits.
 * @param hasInternet whether the phone has found that its network leads to the internet
 */
class StatusCheck(private val base: String, private val hasInternet: () -> Boolean) {
    /** Never takes longer than [limit] milliseconds, not even if the search for the server's name hangs. */
    fun run(key: String, limit: Long): Ping {
        val answer = ArrayBlockingQueue<Ping>(1)
        thread(isDaemon = true, name = "status") { answer.offer(ask(key, limit.toInt())) }
        return answer.poll(limit, TimeUnit.MILLISECONDS) ?: noAnswer()
    }

    private fun ask(key: String, limit: Int): Ping {
        var connection: HttpURLConnection? = null
        val start = System.nanoTime()
        return try {
            connection = URL("$base/widget-api/account/$key").openConnection() as HttpURLConnection
            connection.connectTimeout = limit
            connection.readTimeout = limit
            connection.useCaches = false
            connection.instanceFollowRedirects = false // the key goes to this address only
            if (connection.responseCode != 200) return Ping.ServerProblem
            val text = connection.inputStream.use { it.readBytes().toString(Charsets.UTF_8) }
            val millis = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - start).toInt()
            if (text.trim() == "null") Ping.NotConnected else Ping.Online(Categories.readAccount(text), millis)
        } catch (_: JSONException) {
            Ping.ServerProblem
        } catch (_: UnknownHostException) {
            Ping.NoInternet
        } catch (_: IOException) {
            noAnswer()
        } catch (_: SecurityException) {
            Ping.NoInternet // some phones let the owner take the internet away from an app
        } finally {
            connection?.disconnect()
        }
    }

    private fun noAnswer() = if (hasInternet()) Ping.ServerProblem else Ping.NoInternet
}

/** What the status in the widget shows. */
enum class Look { ONLINE, WAITING, NO_INTERNET, SERVER_PROBLEM, CHECKING }

/**
 * The status that is kept on the phone. All times are in milliseconds since 1970.
 * A check has begun if [began] is newer than [ended]. If it never ends, because the process was stopped,
 * it counts as ended after [LIMIT].
 */
data class Status(
    val last: Look = Look.ONLINE,
    val millis: Int = 0,
    val began: Long = 0,
    val ended: Long = 0,
    /** Expenses have waited since the last check, or were waiting then. */
    val queued: Boolean = false,
) {
    fun checking(now: Long) = began > ended && now - began in 0 until LIMIT

    /** The result is new: say it in words. */
    fun fresh(now: Long) = !checking(now) && now - ended in 0 until SHOW

    fun begin(now: Long) = copy(began = now, ended = minOf(ended, now - 1))

    /** The result of the check that began at [token]. A result that comes too late, after a newer check began, is dropped. */
    fun end(token: Long, ping: Ping, now: Long, waiting: Int): Status = if (began != token || ended >= began) this else copy(
        last = when (ping) {
            is Ping.Online, Ping.NotConnected -> Look.ONLINE // without a key, the whole widget is the connect screen
            Ping.NoInternet -> Look.NO_INTERNET
            Ping.ServerProblem -> Look.SERVER_PROBLEM
        },
        millis = (ping as? Ping.Online)?.millis ?: 0,
        ended = maxOf(now, token),
        queued = waiting > 0,
    )

    /** The system stopped the check that began at [token]: back to what was known before. */
    fun cancel(token: Long) = if (began == token && ended < began) copy(began = 0) else this

    /**
     * @param waiting how many expenses wait now
     * @param seenAt when the account was last read, also by the background work
     */
    fun look(now: Long, waiting: Int, seenAt: Long): Look = when {
        checking(now) -> Look.CHECKING
        last != Look.ONLINE && !(queued && waiting == 0) && seenAt <= ended -> last
        waiting > 0 -> Look.WAITING
        else -> Look.ONLINE // also after a problem, once everything went through
    }

    companion object {
        /** Longer than a check can take, with the time until the system starts it. */
        const val LIMIT = 12_000L

        /** How long the result is shown in words. */
        const val SHOW = 5_000L
    }
}
