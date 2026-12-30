package com.remo.aadhayavyaya.widget

import android.os.Bundle
import androidx.test.runner.AndroidJUnitRunner

/** Refuses to start with an app that knows the real server. */
class PhoneTestRunner : AndroidJUnitRunner() {
    override fun onCreate(arguments: Bundle) {
        check(APP_URL.startsWith("http://127.0.0.1:")) { "Build with -PtestServer=http://127.0.0.1:8099, see src/androidTest/run.sh" }
        super.onCreate(arguments)
    }
}
