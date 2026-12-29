package com.remo.aadhayavyaya.widget.core

import java.io.IOException

/** The form as the phone keeps it. */
interface Form {
    /** The expense whose saving was begun and not finished, or null. */
    val begun: String?

    /** Notes it on the storage. False if that cannot be written. */
    fun begin(id: String): Boolean

    /** Puts [next] in place of the form and removes the note, both in one step. */
    fun finish(next: Draft)
}

/**
 * The queue and the form are two files. The note in between makes sure that an expense that is in the queue is
 * not offered in the form once more, also if the phone stops at the worst moment: it would be saved twice.
 */
object Saving {
    /** Throws an IOException if the phone cannot write it; then the form stays and nothing is saved. */
    fun save(expense: Expense, queue: ExpenseQueue, form: Form) {
        if (!form.begin(expense.id)) throw IOException("Could not write the form")
        queue.add(expense)
        form.finish(Draft(saved = Money.rupees(expense.amount)))
    }

    /** At the start of the app, before anything is sent. */
    fun recover(queue: ExpenseQueue, form: Form) {
        val id = form.begun ?: return
        if (queue.all().any { it.id == id }) form.finish(Draft())
    }
}
