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

    /** There is something to choose. A single subcategory is no choice, except that "Other" asks for a name. */
    fun showsSubs(categories: List<Category>) = subs(categories).size > (if (category == Categories.OTHERS) 0 else 1)

    fun needsSub(categories: List<Category>) = sub == null && showsSubs(categories)

    /** The name that was typed for "Other", if there is one. */
    fun typedName(categories: List<Category>) =
        sub.takeIf { category == Categories.OTHERS && (it == Categories.OTHER || it !in subs(categories)) }

    fun isPicked(tile: String, categories: List<Category>) =
        if (asksForName(tile)) typedName(categories) != null else sub == tile

    fun next(categories: List<Category>): Box? = when {
        category == null || needsSub(categories) -> Box.CATEGORY
        Money.parse(amount) == null -> Box.AMOUNT
        else -> null
    }

    fun ready(categories: List<Category>) = next(categories) == null

    fun pick(name: String, categories: List<Category>): Draft {
        val next = copy(category = name, sub = null, saved = null, page = 0)
        return if (next.showsSubs(categories)) next else next.copy(sub = next.subs(categories).firstOrNull())
    }

    /** Without a category or subcategory that was deleted in the web app since it was picked. */
    fun fit(categories: List<Category>): Draft = when {
        category == null || category == Categories.OTHERS && categories.any { it.name == category } -> this
        categories.none { it.name == category } -> copy(category = null, sub = null)
        sub == null || sub in subs(categories) -> this
        else -> copy(sub = subs(categories).singleOrNull())
    }

    /** "Other" under Others is no subcategory of its own: it asks for a name, see [nameOther]. */
    fun asksForName(sub: String) = category == Categories.OTHERS && sub == Categories.OTHER

    fun pickSub(name: String) = if (asksForName(name)) this else copy(sub = name, saved = null)

    /** Takes the typed name for "Other". Without one nothing new is picked: a subcategory from the list stays. */
    fun nameOther(text: String, categories: List<Category>) =
        if (category != Categories.OTHERS) this
        else copy(sub = clean(text).ifEmpty { sub.takeIf { typedName(categories) == null } }, saved = null)

    /** The back arrow in the Category box: all categories again. */
    fun openCategory() = copy(category = null, sub = null, saved = null, page = 0)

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
