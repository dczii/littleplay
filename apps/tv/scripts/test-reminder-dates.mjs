// Standalone JVM checks for the native calendar rules; no Android device or Gradle required.
import { mkdtempSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const app = join(dirname(fileURLToPath(import.meta.url)), "..");
const moduleDir = join(app, "modules", "local-reminders");
const out = mkdtempSync(join(tmpdir(), "littleplay-reminder-dates-"));
const run = (command, args) => {
  const { status, error } = spawnSync(command, args, { stdio: "inherit" });
  if (status !== 0) throw error ?? new Error(`${command} exited with ${status}`);
};
try {
  run("javac", ["-d", out, join(moduleDir, "android", "src", "main", "java", "expo", "modules",
    "localreminders", "ReminderDates.java"), join(moduleDir, "tests", "ReminderDatesTest.java")]);
  run("java", ["-cp", out, "ReminderDatesTest"]);
} finally {
  rmSync(out, { recursive: true, force: true });
}
