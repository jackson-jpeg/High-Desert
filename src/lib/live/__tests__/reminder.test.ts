import { describe, it, expect } from "vitest";
import { requestReminderIcs, requestReminderName, REMIND_BEFORE_MIN } from "../reminder";

/**
 * "Remind me" (2026-12-21, docs/request-line.md): the calendar file for a
 * night's request hour. The times are worked out here from the calendar, not
 * from the code's own helpers: 8 PM Pacific is 04:00 UTC the next morning in
 * winter (PST, UTC-8) and 03:00 UTC in summer (PDT, UTC-7); before the station
 * day 2026-11-14 the hour was 10 PM.
 */
const ORIGIN = "https://highdesert.space";
const NOW = Date.UTC(2026, 11, 21, 1, 30);
const field = (ics: string, name: string) => ics.split("\r\n").find((l) => l.startsWith(`${name}:`))?.slice(name.length + 1);

describe("requestReminderIcs", () => {
  it("winter: 8 PM Pacific is 04:00 UTC the next day, for an hour", () => {
    const ics = requestReminderIcs("2026-12-21", NOW, ORIGIN);
    expect(field(ics, "DTSTART")).toBe("20261222T040000Z");
    expect(field(ics, "DTEND")).toBe("20261222T050000Z");
    expect(field(ics, "DTSTAMP")).toBe("20261221T013000Z");
  });

  it("summer: 8 PM Pacific is 03:00 UTC (daylight time)", () => {
    expect(field(requestReminderIcs("2027-07-04", NOW, ORIGIN), "DTSTART")).toBe("20270705T030000Z");
  });

  it("before 2026-11-14 the request hour was 10 PM", () => {
    expect(field(requestReminderIcs("2026-11-01", NOW, ORIGIN), "DTSTART")).toBe("20261102T060000Z");
  });

  it("an alarm 10 minutes before, and the way back to /live", () => {
    const ics = requestReminderIcs("2026-12-21", NOW, ORIGIN);
    expect(REMIND_BEFORE_MIN).toBe(10);
    expect(ics).toContain("BEGIN:VALARM\r\nACTION:DISPLAY\r\n");
    expect(field(ics, "TRIGGER")).toBe("-PT10M");
    expect(field(ics, "URL")).toBe("https://highdesert.space/live");
    expect(field(ics, "DESCRIPTION")).toContain("8 PM Pacific");
    expect(field(ics, "DESCRIPTION")).toContain("https://highdesert.space/live");
    expect(field(ics, "UID")).toBe("request-2026-12-21@highdesert.space");
  });

  it("is a well-formed calendar: CRLF lines, one event, TEXT escaped, no em dash", () => {
    const ics = requestReminderIcs("2026-12-21", NOW, ORIGIN);
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics.split("\r\n").filter((l) => l === "BEGIN:VEVENT")).toHaveLength(1);
    expect(ics.replace(/\r\n/g, "")).not.toMatch(/\n/);
    // "Tune in: https://..." keeps its colon; a comma in TEXT is escaped.
    expect(field(ics, "SUMMARY")).toBe("High Desert: tonight's request");
    expect(requestReminderIcs("2026-12-21", NOW, ORIGIN)).not.toContain("\u2014");
  });

  it("names the file for the night", () => {
    expect(requestReminderName("2026-12-21")).toBe("high-desert-request-2026-12-21.ics");
  });
});
