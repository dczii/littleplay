package expo.modules.localreminders

import android.content.Context
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class LocalRemindersModule : Module() {
  private fun context(): Context = appContext.reactContext?.applicationContext
    ?: throw IllegalStateException("React context lost")
  @Volatile private var pendingTap: String? = null

  override fun definition() = ModuleDefinition {
    Name("LocalReminders")
    Events("onReminderOpened")

    Function("state") { ReminderScheduler.state(context()) }
    Function("prepare") { ReminderScheduler.prepare(context()) }
    Function("dismiss") { ReminderScheduler.dismiss(context()) }
    Function("setEnabled") { enabled: Boolean, active: Boolean ->
      ReminderScheduler.setEnabled(context(), enabled, active)
    }
    Function("visit") { active: Boolean -> ReminderScheduler.visit(context(), active) }
    Function("takeOpened") {
      val activityIntent = appContext.currentActivity?.intent
      val token = pendingTap ?: activityIntent?.getStringExtra(ReminderScheduler.OPEN_TOKEN)
      pendingTap = null
      activityIntent?.removeExtra(ReminderScheduler.OPEN_TOKEN)
      ReminderScheduler.consumeOpen(context(), token)
    }
    OnNewIntent { intent ->
      intent.getStringExtra(ReminderScheduler.OPEN_TOKEN)?.let {
        pendingTap = it
        intent.removeExtra(ReminderScheduler.OPEN_TOKEN)
        sendEvent("onReminderOpened", emptyMap<String, Any>())
      }
    }
  }
}
