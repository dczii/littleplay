package expo.modules.localreminders

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class ReminderReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    try {
      ReminderScheduler.handle(context, intent)
    } catch (_: Exception) {
      // Scheduling and delivery are best-effort; never crash LittlePlay.
    }
  }
}
