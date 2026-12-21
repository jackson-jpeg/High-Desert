import { requestHourLabel, requestStartAt } from "./pacific";

/**
 * "Remind me" for tonight's Request Line (2026-12-21, docs/request-line.md,
 * "Remind me"). Coming back is the funnel's weakest step (13% of first visits
 * return, 9% on a desktop), and the station's one fixed hour is the request
 * at 8 PM Pacific. A calendar file the browser makes: one event at the
 * request hour with an alarm 10 minutes before and a link back to /live.
 * No service, no push, no address: the file never leaves the listener's
 * device until their calendar app takes it.
 */

/** Minutes before the request hour that the calendar's alarm goes off. */
export const REMIND_BEFORE_MIN = 10;

const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** RFC 5545 TEXT: backslash, semicolon, comma and newline escaped. */
const text = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

/** The .ics for `day`'s request hour. `origin` is the site (https://highdesert.space). */
export function requestReminderIcs(day: string, nowMs: number, origin: string): string {
  const start = requestStartAt(day);
  const live = new URL("/live", origin).href;
  const hour = requestHourLabel(day);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//High Desert//Request Line//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:request-${day}@${new URL(origin).host}`,
    `DTSTAMP:${stamp(nowMs)}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(start + 3_600_000)}`,
    `SUMMARY:${text("High Desert: tonight's request")}`,
    `DESCRIPTION:${text(`The listeners' pick plays at ${hour} Pacific on High Desert Live. Tune in: ${live}`)}`,
    `URL:${live}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${text("Tonight's request on High Desert starts soon")}`,
    `TRIGGER:-PT${REMIND_BEFORE_MIN}M`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

/** The file's name, so a calendar app or the downloads folder says what it is. */
export function requestReminderName(day: string): string {
  return `high-desert-request-${day}.ics`;
}
