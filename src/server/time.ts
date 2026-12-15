export const DAYS = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function parts(d: Date, tz: string) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
      .formatToParts(d).map((x) => [x.type, x.value]),
  );
  return p as Record<"year" | "month" | "day" | "hour" | "minute" | "second", string>;
}
export const dowOf = (date: string) => ((new Date(date + "T00:00:00Z").getUTCDay() + 6) % 7) + 1;

/** "Now" on campus. In demo mode Sunday shows Monday's timetable, so there is always something to try. */
export function campusNow(s: { timezone: string; demo_mode: boolean }, at = new Date()) {
  const p = parts(at, s.timezone);
  const date = `${p.year}-${p.month}-${p.day}`;
  const dow = dowOf(date);
  const substituted = s.demo_mode && dow === 7;
  return { date, time: `${p.hour}:${p.minute}`, dow, scheduleDow: substituted ? 1 : dow, substituted };
}

/** Converts a wall-clock time on campus to an instant. */
export function campusInstant(date: string, time: string, tz: string) {
  const guess = new Date(`${date}T${time.slice(0, 5)}:00Z`);
  const p = parts(guess, tz);
  const seen = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return new Date(guess.getTime() - (seen - guess.getTime()));
}
export const addMin = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);
export const validTimezone = (tz: string) => {
  try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; }
};
