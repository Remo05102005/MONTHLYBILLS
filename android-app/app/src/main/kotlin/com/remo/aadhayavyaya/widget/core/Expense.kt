package com.remo.aadhayavyaya.widget.core

import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale

/**
 * One saved expense. Its [id] and content never change after it is made, so sending it again
 * writes the same record and never a second one.
 */
data class Expense(
    val id: String,
    val month: String,
    /** The account it belongs to. Null: saved before the first login, so it goes to the account that logs in. */
    val uid: String?,
    val category: String,
    val sub: String?,
    val description: String?,
    val amount: String,
    val date: String,
    /** How often the database refused it although the key was good. */
    val refusals: Int = 0,
) {
    /** Set aside: it does not hold up the others, and is sent again only when the person asks. */
    val refused get() = refusals >= MAX_REFUSALS

    /** Such as "₹45 Milk". */
    val label get() = Money.rupees(amount) + " " + (sub ?: category)

    /** The day on the person's own calendar; [date] is in UTC. */
    fun day(zone: ZoneId): LocalDate = Instant.parse(date).atZone(zone).toLocalDate()

    /** The body of the request. */
    fun body(key: String): String = JSONObject()
        .put("type", "expense")
        .put("category", category)
        .apply {
            sub?.let { put("subCategory", it) }
            description?.let { put("description", it) }
        }
        .put("amount", amount.toBigDecimal())
        .put("date", date)
        .put("widgetToken", key)
        .toString()

    /** One line for the queue file. JSON escapes line breaks, so it is always one line. */
    fun toLine(): String = JSONObject()
        .put("id", id).put("month", month).put("category", category).put("amount", amount).put("date", date)
        .put("refusals", refusals)
        .apply {
            uid?.let { put("uid", it) }
            sub?.let { put("sub", it) }
            description?.let { put("description", it) }
        }
        .toString()

    companion object {
        const val MAX_REFUSALS = 3
        private val MONTH = DateTimeFormatter.ofPattern("MM_uuuu", Locale.ROOT)
        private val DATE = DateTimeFormatter.ofPattern("uuuu-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.ROOT).withZone(ZoneOffset.UTC)

        fun id(now: Instant, random: Int) = "w" + now.toEpochMilli() + random.toString().padStart(6, '0')

        /** The month on the person's own calendar. */
        fun month(now: Instant, zone: ZoneId): String = MONTH.format(now.atZone(zone))

        /** Always UTC with 3 digits of milliseconds, as the database rules demand. */
        fun date(now: Instant): String = DATE.format(now)

        fun fromLine(line: String): Expense {
            val json = JSONObject(line)
            fun text(name: String) = if (json.has(name)) json.getString(name) else null
            return Expense(
                json.getString("id"), json.getString("month"), text("uid"), json.getString("category"), text("sub"),
                text("description"), json.getString("amount"), json.getString("date"), json.optInt("refusals"),
            )
        }
    }
}
