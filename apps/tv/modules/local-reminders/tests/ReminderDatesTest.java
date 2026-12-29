import expo.modules.localreminders.ReminderDates;
import java.time.Instant;
import java.util.TimeZone;

public class ReminderDatesTest {
  private static long ms(String timestamp) { return Instant.parse(timestamp).toEpochMilli(); }
  private static void expect(boolean value) { if (!value) throw new AssertionError(); }
  public static void main(String[] args) {
    TimeZone manila = TimeZone.getTimeZone("Asia/Manila");
    TimeZone ny = TimeZone.getTimeZone("America/New_York");
    expect(ReminderDates.dueAt(ms("2026-12-29T12:00:00Z"), 3, manila) == ms("2027-01-01T02:00:00Z"));
    expect(ReminderDates.dueAt(ms("2026-12-29T12:00:00Z"), 10, manila) == ms("2027-01-08T02:00:00Z"));
    // Spring forward and fall back still hit 10:00 local.
    expect(ReminderDates.dueAt(ms("2026-03-06T18:00:00Z"), 3, ny) == ms("2026-03-09T14:00:00Z"));
    expect(ReminderDates.dueAt(ms("2026-10-30T18:00:00Z"), 3, ny) == ms("2026-11-02T15:00:00Z"));
    expect(ReminderDates.shouldSchedule(2000, 1000, false));
    expect(!ReminderDates.shouldSchedule(2000, 1000, true));
    expect(!ReminderDates.shouldSchedule(1000, 2000, false));
    System.out.println("Reminder calendar and restore tests passed");
  }
}
