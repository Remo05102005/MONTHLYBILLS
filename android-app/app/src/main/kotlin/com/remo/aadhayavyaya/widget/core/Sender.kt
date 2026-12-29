package com.remo.aadhayavyaya.widget.core

import java.io.IOException
import java.util.concurrent.locks.ReentrantLock
import kotlin.concurrent.withLock

sealed interface AccountReply {
    data class Connected(val account: Account) : AccountReply

    /** The key has no login yet, or it was revoked. */
    data object NotConnected : AccountReply

    /** No internet, or no sensible answer: nothing is known. */
    data object Unknown : AccountReply
}

interface Api {
    fun account(key: String): AccountReply

    /** Gives the HTTP status, or [NO_ANSWER]. */
    fun send(uid: String, expense: Expense, key: String): Int

    companion object {
        const val NO_ANSWER = 0
    }
}

/** What the sender has to know and to keep about the login. */
interface Login {
    val key: String
    val account: Account?
    fun connected(account: Account)
    fun disconnected()
}

/**
 * Checks the login and sends the queue. An expense leaves the queue only after the database has confirmed it.
 * Two runs at the same time wait for each other.
 */
class Sender(private val queue: ExpenseQueue, private val api: Api, private val login: Login) {
    enum class Outcome { DONE, TRY_LATER, LOG_IN }

    private val lock = ReentrantLock()

    /** @param check ask for the account first, even if one is known: is the key still good, are there new categories? */
    fun run(check: Boolean, stopped: () -> Boolean = { false }): Outcome = lock.withLock {
        try {
            work(check, stopped)
        } catch (_: IOException) {
            Outcome.TRY_LATER // the phone's storage is full: the queue is as it was
        }
    }

    private fun work(check: Boolean, stopped: () -> Boolean): Outcome {
        if (check || login.account == null) {
            when (ask()) {
                AccountReply.NotConnected -> return Outcome.LOG_IN
                AccountReply.Unknown -> return Outcome.TRY_LATER
                is AccountReply.Connected -> Unit
            }
        }
        val failed = mutableSetOf<String>()
        while (true) {
            val uid = login.account?.uid ?: return Outcome.LOG_IN
            queue.claim(uid)
            // Read again each time, so an expense that is saved during the run goes along.
            val next = queue.waiting(uid).firstOrNull { it.id !in failed } ?: break
            if (stopped()) return Outcome.TRY_LATER
            when (api.send(uid, next, login.key)) {
                Api.NO_ANSWER -> return Outcome.TRY_LATER
                BUSY, UNAVAILABLE -> return Outcome.TRY_LATER // it asks for a pause, so do not send it the whole queue
                // With a full storage it cannot leave the queue. Sent again later it is the same record; the others go on.
                in 200..299 -> if (!written { queue.remove(next.id) }) failed += next.id
                400, 401, 403 -> when (val reply = ask()) {
                    AccountReply.NotConnected -> return Outcome.LOG_IN
                    AccountReply.Unknown -> return Outcome.TRY_LATER
                    // The key is good, so it is this one expense. After a few times it is set aside.
                    is AccountReply.Connected -> {
                        if (reply.account.uid == uid) written { queue.countRefusal(next.id) }
                        failed += next.id
                    }
                }
                else -> failed += next.id // a fault on the server: the others may still get through
            }
        }
        val left = queue.waiting(login.account?.uid)
        return if (left.isEmpty()) Outcome.DONE else Outcome.TRY_LATER
    }

    private fun written(change: () -> Unit): Boolean = try {
        change()
        true
    } catch (_: IOException) {
        false
    }

    private fun ask(): AccountReply = api.account(login.key).also {
        when (it) {
            is AccountReply.Connected -> login.connected(it.account)
            AccountReply.NotConnected -> login.disconnected()
            AccountReply.Unknown -> Unit
        }
    }

    private companion object {
        const val BUSY = 429
        const val UNAVAILABLE = 503
    }
}
