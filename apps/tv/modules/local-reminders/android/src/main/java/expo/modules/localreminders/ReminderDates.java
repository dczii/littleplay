package expo.modules.localreminders;

import java.util.Calendar;
import java.util.TimeZone;

/** Calendar days, not fixed 24-hour intervals: maintain 10:00 across DST. */
public final class ReminderDates {
  private ReminderDates() {}

  public static long dueAt(long lastVisit, int days, TimeZone zone) {
    Calendar calendar = Calendar.getInstance(zone);
    calendar.setTimeInMillis(lastVisit);
    calendar.add(Calendar.DATE, days);
    calendar.set(Calendar.HOUR_OF_DAY, 10);
    calendar.set(Calendar.MINUTE, 0);
    calendar.set(Calendar.SECOND, 0);
    calendar.set(Calendar.MILLISECOND, 0);
    return calendar.getTimeInMillis();
  }

  public static boolean shouldSchedule(long due, long now, boolean delivered) {
    return !delivered && due > now;
  }
}
