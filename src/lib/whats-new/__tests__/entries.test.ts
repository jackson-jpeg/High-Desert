import { describe, expect, it } from "vitest";
import { LOG, LOG_LATEST, logByDay } from "../entries";

/**
 * The Station Log's own rules (CLAUDE.md, "The Station Log"): a real date,
 * newest first, no em dash, no duplicate, no name and no "I".
 */
const FIRST_DAY = "2026-02-01"; // the repository's first commits
const today = new Date().toISOString().slice(0, 10);

describe("the Station Log", () => {
  it("every date is a real day, between the site's start and today", () => {
    for (const e of LOG) {
      expect(e.date, e.text).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const d = new Date(`${e.date}T12:00:00Z`);
      expect(Number.isNaN(d.getTime()), e.date).toBe(false);
      expect(d.toISOString().slice(0, 10), `${e.date} is not a calendar day`).toBe(e.date);
      expect(e.date >= FIRST_DAY, e.date).toBe(true);
      expect(e.date <= today, `${e.date} is in the future`).toBe(true);
    }
  });

  it("newest first, and the dot compares against the newest", () => {
    for (let i = 1; i < LOG.length; i++) expect(LOG[i].date <= LOG[i - 1].date, `${LOG[i].date} after ${LOG[i - 1].date}`).toBe(true);
    expect(LOG_LATEST).toBe(LOG.map((e) => e.date).sort().at(-1));
    expect(logByDay().map((d) => d.date)).toEqual([...new Set(LOG.map((e) => e.date))]);
  });

  it("no em dash, no duplicate, one or two plain sentences", () => {
    const seen = new Set<string>();
    for (const e of LOG) {
      expect(e.text, "em dash").not.toMatch(/\u2014/);
      const key = e.text.toLowerCase().replace(/\W+/g, " ").trim();
      expect(seen.has(key), `duplicate: ${e.text}`).toBe(false);
      seen.add(key);
      expect(["new", "better", "fixed"]).toContain(e.kind);
      const sentences = e.text.split(/(?<=[.!?])\s+(?=[A-Z])/).length;
      expect(sentences, e.text).toBeLessThanOrEqual(2);
    }
  });

  it("the station speaks: no I, no me, no names of whoever asked, no commit talk", () => {
    for (const e of LOG) {
      expect(e.text, e.text).not.toMatch(/\b(I|I'm|I've|me|my)\b/);
      expect(e.text, e.text).not.toMatch(/\b(Jackson|Nibiki|commit|merge|deploy|refactor|mutation|e2e)\b/i);
    }
  });
});
