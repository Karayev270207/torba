package com.mediaflow.mobile.engine

/** Holds text shared to the app ("Share → MediaFlow") until JavaScript consumes it. */
object SharedIntentHolder {
  @Volatile private var pending: String? = null

  fun offer(text: String?) {
    val t = text?.trim()?.take(4096)
    if (!t.isNullOrEmpty()) pending = t
  }

  fun consume(): String? {
    val t = pending
    pending = null
    return t
  }
}
