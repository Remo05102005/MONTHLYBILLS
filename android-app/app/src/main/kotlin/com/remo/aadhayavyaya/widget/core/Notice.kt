package com.remo.aadhayavyaya.widget.core

import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZonedDateTime
import java.util.concurrent.TimeUnit

/** When the phone reminds of the day's expenses. */
object Reminder {
    private val AT: LocalTime = LocalTime.of(21, 0)

    /** Android may come late. Until midnight it still helps, after it nobody needs it; and a clock that was moved may bring it in the morning. */
    private val FROM: LocalTime = AT.minusHours(1)

    fun next(now: ZonedDateTime): ZonedDateTime {
        val today = now.toLocalDate().atTime(AT).atZone(now.zone)
        return if (today.isAfter(now)) today else now.toLocalDate().plusDays(1).atTime(AT).atZone(now.zone)
    }

    /**
     * @param added the day on which something was added on this phone last, such as 2027-01-02
     * @param reminded the day of the last reminder
     */
    fun isDue(now: LocalDateTime, added: String?, reminded: String?): Boolean {
        val today = now.toLocalDate().toString()
        return !now.toLocalTime().isBefore(FROM) && added != today && reminded != today
    }
}

/** What is wrong with the servers, for the notification. */
enum class Problem {
    /** The main database does not answer. */
    DOWN,

    /** The main database has lost entries that the backup still has. */
    DAMAGED,

    /** There was no new backup for some time. */
    NO_BACKUP;

    companion object {
        /** One bad evening with weak internet is no news. */
        private val NO_BACKUP_AFTER = TimeUnit.DAYS.toMillis(2)

        /**
         * @param on the app uses the backup
         * @param failedSince when the backup server first gave no answer, 0 if it answers
         */
        fun of(on: Boolean, reason: String, failedSince: Long, now: Long): Problem? = when {
            on -> if (reason == "damaged") DAMAGED else DOWN
            failedSince > 0 && now - failedSince > NO_BACKUP_AFTER -> NO_BACKUP
            else -> null
        }
    }
}
