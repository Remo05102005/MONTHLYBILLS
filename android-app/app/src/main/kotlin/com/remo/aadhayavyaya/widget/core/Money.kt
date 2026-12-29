package com.remo.aadhayavyaya.widget.core

import java.math.BigDecimal

object Money {
    /** Whole digits that fit in the widget: up to ₹99,99,999.99. */
    const val DIGITS = 7

    /** The amount in a text such as "1250.5" or "1250.", or null if there is none that can be saved. */
    fun parse(text: String): BigDecimal? = text.removeSuffix(".").toBigDecimalOrNull()?.takeIf { it.signum() > 0 }

    private val CURRENCY = Regex("^\\s*(₹|Rs[.]?)")
    private val GROUPED = Regex("[0-9]{1,3}(,[0-9]{2,3})*,[0-9]{3}([.][0-9]*)?")

    /**
     * What a keyboard or a copied text such as "₹1,250.50" means, in the digits 0 to 9 with a point. Some keyboards
     * give the digits of their own language, or a comma for the point.
     */
    fun typed(text: String): String {
        val plain = text.map { if (it.isDigit()) '0' + Character.digit(it, 10) else if (it == '٫') '.' else it }
            .joinToString("").replace(CURRENCY, "").trim()
        return if (GROUPED.matches(plain)) plain.replace(",", "") else plain.replace(',', '.')
    }

    /** Without zeros at the end and never in the form 1E+2: 1250.50 becomes 1250.5. */
    fun plain(amount: BigDecimal): String = amount.stripTrailingZeros().toPlainString()

    /** "125000.5" becomes "₹1,25,000.5". Keeps a point at the end while someone is still typing. */
    fun rupees(text: String): String {
        val whole = text.substringBefore('.').ifEmpty { "0" }
        val part = if ('.' in text) "." + text.substringAfter('.') else ""
        val last = whole.takeLast(3)
        val pairs = whole.dropLast(3).reversed().chunked(2).joinToString(",").reversed()
        return "₹" + (if (pairs.isEmpty()) last else "$pairs,$last") + part
    }
}
