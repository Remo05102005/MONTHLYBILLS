package com.remo.aadhayavyaya.widget.core

import java.time.Instant
import java.time.ZoneId

/** The box that the form asks for next. */
enum class Box { CATEGORY, AMOUNT }

/** The form in the widget. Every change makes a new one. */
data class Draft(
    val category: String? = null,
    val sub: String? = null,
    val amount: String = "",
    val note: String = "",
    /** The amount that was saved last, such as "₹45", until the next tap. */
    val saved: String? = null,
    /** Which page of tiles is shown, when there are more than fit. */
    val page: Int = 0,
) {
    /** What the Category box says: "Petrol, Bike". */
    val categoryText get() = if (sub == null) category else "$category, $sub"

    fun subs(categories: List<Category>) = categories.firstOrNull { it.name == category }?.subs.orEmpty()

    /** The subcategories take the place of the tiles until one is picked. */
    fun needsSub(categories: List<Category>) = category != null && sub == null && subs(categories).isNotEmpty()

    fun next(categories: List<Category>): Box? = when {
        category == null || needsSub(categories) -> Box.CATEGORY
        Money.parse(amount) == null -> Box.AMOUNT
        else -> null
    }

    fun ready(categories: List<Category>) = next(categories) == null

    fun pick(name: String) = copy(category = name, sub = null, saved = null, page = 0)

    /** "Other" under Others is no subcategory of its own: it asks for a name, see [nameOther]. */
    fun asksForName(sub: String) = category == Categories.OTHERS && sub == Categories.OTHER

    fun pickSub(name: String) = if (asksForName(name)) this else copy(sub = name, saved = null, page = 0)

    /** The name that was typed for "Other". Without one, the subcategory is still to be picked. */
    fun nameOther(text: String) =
        if (category != Categories.OTHERS) this else copy(sub = clean(text).ifEmpty { null }, saved = null, page = 0)

    /** A tap on the Category box: from the subcategories back to all categories, else to the subcategories again. */
    fun openCategory(categories: List<Category>) =
        if (needsSub(categories)) copy(category = null, saved = null, page = 0) else copy(sub = null, saved = null, page = 0)

    fun nextPage() = copy(page = page + 1, saved = null)

    fun write(amount: String, note: String) = copy(
        amount = if (isAmount(amount)) amount else this.amount,
        note = clean(note),
        saved = null,
    )

    fun withoutSaved() = copy(saved = null)

    /** Only for a form that is [ready]. */
    fun toExpense(uid: String?, now: Instant, zone: ZoneId, random: Int) = Expense(
        id = Expense.id(now, random),
        month = Expense.month(now, zone),
        uid = uid,
        category = requireNotNull(category),
        sub = sub?.let { cut(it) },
        description = note.ifEmpty { null },
        amount = Money.plain(requireNotNull(Money.parse(amount))),
        date = Expense.date(now),
    )

    companion object {
        /** The most that the database takes for a subcategory; notes are kept to the same length. */
        const val TEXT_LENGTH = 100

        private val AMOUNT = Regex("[0-9]{0,${Money.DIGITS}}([.][0-9]{0,2})?")

        /** Whether the Amount box takes [text]: also half typed, such as "12.". */
        fun isAmount(text: String) = AMOUNT.matches(text)

        private fun clean(text: String) = cut(text.trim().replace(Regex("\\s+"), " ")).trim()

        /** Cuts to [TEXT_LENGTH] characters without cutting an emoji in two. */
        fun cut(text: String): String = when {
            text.length <= TEXT_LENGTH -> text
            text[TEXT_LENGTH - 1].isHighSurrogate() -> text.substring(0, TEXT_LENGTH - 1)
            else -> text.substring(0, TEXT_LENGTH)
        }
    }
}
