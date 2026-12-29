package expo.modules.localreminders

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.UiModeManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.os.Build
import java.util.TimeZone

/** All state is device-local. There is no Firebase SDK, token, or network request. */
internal object ReminderScheduler {
  const val OPEN_TOKEN = "littleplay.reminder.opened"
  private const val ALARM_ACTION = "com.littleplay.tv.LOCAL_REMINDER"
  private const val CHANNEL = "littleplay_inactivity_v1"
  private const val PREFS = "littleplay_local_reminders"
  private val days = intArrayOf(3, 10)
  private var foreground = false

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
  private fun manager(context: Context) = context.getSystemService(NotificationManager::class.java)
  private fun alarms(context: Context) = context.getSystemService(AlarmManager::class.java)
  private fun id(day: Int) = 7300 + day

  fun supported(context: Context): Boolean {
    val tvMode = context.getSystemService(UiModeManager::class.java)?.currentModeType ==
      Configuration.UI_MODE_TYPE_TELEVISION
    return !tvMode && !context.packageManager.hasSystemFeature(PackageManager.FEATURE_LEANBACK)
  }

  fun allowed(context: Context): Boolean {
    if (!supported(context)) return false
    if (Build.VERSION.SDK_INT >= 33 &&
      context.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    ) return false
    val manager = manager(context) ?: return false
    if (!manager.areNotificationsEnabled()) return false
    return Build.VERSION.SDK_INT < 26 ||
      manager.getNotificationChannel(CHANNEL)?.importance != NotificationManager.IMPORTANCE_NONE
  }

  @Synchronized
  fun state(context: Context): Map<String, Boolean> {
    val prefs = prefs(context)
    return mapOf(
      "available" to supported(context),
      "enabled" to prefs.getBoolean("enabled", false),
      "allowed" to allowed(context),
      "asked" to prefs.getBoolean("asked", false),
      "dismissed" to prefs.getBoolean("dismissed", false)
    )
  }

  @Synchronized
  fun prepare(context: Context) {
    if (!supported(context)) return
    if (Build.VERSION.SDK_INT >= 26) {
      val channel = NotificationChannel(CHANNEL, "LittlePlay reminders", NotificationManager.IMPORTANCE_LOW).apply {
        description = "Optional reminders after a few days away from LittlePlay"
        setSound(null, null)
        enableVibration(false)
        enableLights(false)
        setShowBadge(false)
      }
      manager(context)?.createNotificationChannel(channel)
    }
    check(prefs(context).edit().putBoolean("asked", true).putBoolean("dismissed", true).commit())
  }

  @Synchronized
  fun dismiss(context: Context) {
    check(prefs(context).edit().putBoolean("dismissed", true).commit())
  }

  @Synchronized
  fun setEnabled(context: Context, enabled: Boolean, active: Boolean): Boolean {
    if (enabled && !allowed(context)) return false
    val prefs = prefs(context)
    if (!prefs.edit().putBoolean("enabled", enabled).putBoolean("dismissed", true).commit()) return false
    if (!enabled) {
      prefs.edit().remove("lastVisit").remove("sentMask").commit()
      cancel(context, clearNotices = true)
      return true
    }
    try {
      visit(context, active)
      return true
    } catch (error: Exception) {
      prefs.edit().putBoolean("enabled", false).remove("lastVisit").remove("sentMask").commit()
      cancel(context, clearNotices = true)
      throw error
    }
  }

  /** Fixed request codes + a stored revision prevent duplicate and stale alarm delivery. */
  private fun alarmIntent(context: Context, day: Int, revision: Long, flags: Int): PendingIntent? {
    val intent = Intent(context, ReminderReceiver::class.java).setAction(ALARM_ACTION)
      .putExtra("day", day).putExtra("revision", revision)
    return PendingIntent.getBroadcast(context, id(day), intent, flags or PendingIntent.FLAG_IMMUTABLE)
  }

  private fun cancel(context: Context, clearNotices: Boolean) {
    for (day in days) {
      alarmIntent(context, day, 0, PendingIntent.FLAG_NO_CREATE)?.let {
        alarms(context)?.cancel(it)
        it.cancel()
      }
      if (clearNotices) manager(context)?.cancel(id(day))
    }
  }

  @Synchronized
  fun visit(context: Context, active: Boolean) {
    foreground = active
    if (!supported(context)) return
    val prefs = prefs(context)
    if (!prefs.getBoolean("enabled", false) || !allowed(context)) {
      cancel(context, clearNotices = true)
      return
    }
    val revision = prefs.getLong("revision", 0L) + 1
    check(prefs.edit().putLong("revision", revision)
      .putLong("lastVisit", System.currentTimeMillis()).putInt("sentMask", 0).commit())
    cancel(context, clearNotices = true)
    restore(context)
  }

  /** Restore future alarms after a reboot, update or local clock/time-zone change. */
  @Synchronized
  fun restore(context: Context) {
    if (!supported(context)) return
    cancel(context, clearNotices = false)
    val prefs = prefs(context)
    if (!prefs.getBoolean("enabled", false) || !allowed(context)) return
    val lastVisit = prefs.getLong("lastVisit", 0L)
    if (lastVisit <= 0L) return
    val revision = prefs.getLong("revision", 0L)
    val mask = prefs.getInt("sentMask", 0)
    val now = System.currentTimeMillis()
    for ((index, day) in days.withIndex()) {
      val due = ReminderDates.dueAt(lastVisit, day, TimeZone.getDefault())
      if (!ReminderDates.shouldSchedule(due, now, (mask and (1 shl index)) != 0)) continue
      val pending = alarmIntent(context, day, revision, PendingIntent.FLAG_UPDATE_CURRENT) ?: continue
      // Inexact and idle-tolerant. No exact-alarm permission is requested.
      checkNotNull(alarms(context)).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, due, pending)
    }
  }

  @Synchronized
  fun handle(context: Context, intent: Intent) {
    if (!supported(context)) return
    if (intent.action != ALARM_ACTION) {
      restore(context)
      return
    }
    val prefs = prefs(context)
    if (!prefs.getBoolean("enabled", false) || !allowed(context) || foreground) return
    val day = intent.getIntExtra("day", 0)
    val index = days.indexOf(day)
    if (index < 0) return
    val revision = prefs.getLong("revision", 0L)
    if (intent.getLongExtra("revision", -1) != revision) return
    val mask = prefs.getInt("sentMask", 0)
    if ((mask and (1 shl index)) != 0) return
    val lastVisit = prefs.getLong("lastVisit", 0L)
    if (lastVisit <= 0L) return
    if (System.currentTimeMillis() < ReminderDates.dueAt(lastVisit, day, TimeZone.getDefault())) {
      restore(context)
      return
    }
    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return
    val token = "$revision:$day"
    launch.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    launch.putExtra(OPEN_TOKEN, token)
    val open = PendingIntent.getActivity(context, id(day), launch,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val body = if (day == 3) "Planning some screen time? Your LittlePlay timer is ready when you are."
      else "Want to change things up? Review your child's shows and timer."
    @Suppress("DEPRECATION")
    val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(context, CHANNEL)
      else Notification.Builder(context).setPriority(Notification.PRIORITY_LOW)
    val notification = builder.setSmallIcon(R.drawable.ic_littleplay_reminder)
      .setContentTitle("LittlePlay").setContentText(body)
      .setStyle(Notification.BigTextStyle().bigText(body))
      .setContentIntent(open).setAutoCancel(true).setVisibility(Notification.VISIBILITY_PRIVATE)
      .setOnlyAlertOnce(true).build()
    // Persist before posting so a duplicated alarm cannot produce an extra reminder.
    if (!prefs.edit().putInt("sentMask", mask or (1 shl index))
        .putString("posted_$day", token).commit()) return
    manager(context)?.notify(id(day), notification)
  }

  @Synchronized
  fun consumeOpen(context: Context, token: String?): Boolean {
    if (token == null || !supported(context)) return false
    val day = token.substringAfterLast(':').toIntOrNull() ?: return false
    if (day !in days) return false
    val prefs = prefs(context)
    if (prefs.getString("posted_$day", null) != token ||
      prefs.getString("opened_$day", null) == token) return false
    return prefs.edit().putString("opened_$day", token).commit()
  }
}
