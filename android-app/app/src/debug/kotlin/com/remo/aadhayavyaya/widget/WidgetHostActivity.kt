package com.remo.aadhayavyaya.widget

import android.app.Activity
import android.graphics.Color
import android.os.Bundle
import android.widget.FrameLayout

/** An empty Home screen for the tests, which put the widget in it. It has to be here: a test cannot bring its own screen. */
class WidgetHostActivity : Activity() {
    lateinit var place: FrameLayout
        private set

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        place = FrameLayout(this).apply { setBackgroundColor(Color.rgb(0x6B, 0x8E, 0xA8)) }
        setContentView(place)
    }
}
