/**
 * The Station Log: what changed on High Desert, for listeners (/whats-new,
 * its feed, the dot on the menu link). One file, newest first.
 *
 * The rule (CLAUDE.md, "The Station Log"): every deploy a listener would
 * notice adds its line here in the same commit, dated the day it goes live.
 * Plain words about what a listener gets, never commit talk; one or two
 * sentences; no em dash. `asked` when a listener asked for it or reported
 * it: the page says "A listener asked" or "A listener reported it", never a
 * name. entries.test.ts holds the dates, the order, the dashes and duplicates.
 */

export type LogKind = "new" | "better" | "fixed";

export interface LogEntry {
  /** The day it went live on highdesert.space, yyyy-mm-dd. */
  date: string;
  kind: LogKind;
  text: string;
  asked?: "asked" | "reported";
}

export const WHATS_NEW_PATH = "/whats-new";
export const WHATS_NEW_FEED_PATH = "/whats-new/feed.xml";
export const WHATS_NEW_TITLE = "Station Log";
export const WHATS_NEW_DESCRIPTION =
  "What's new on High Desert, the Art Bell radio archive: every change a listener would notice, newest first.";

export const KIND_LABEL: Record<LogKind, string> = { new: "New", better: "Better", fixed: "Fixed" };

export const ASKED_LABEL: Record<NonNullable<LogEntry["asked"]>, string> = {
  asked: "A listener asked.",
  reported: "A listener reported it.",
};

export const LOG: readonly LogEntry[] = [
  { date: "2026-12-25", kind: "new", text: "Christmas on the high desert: a string of lights along the top of every page, a tree in the tray, and a Joshua tree in lights on the desert night, with a saucer and its reindeer going by the moon. Out until New Year's Day." },
  { date: "2026-12-24", kind: "new", text: "The Station Log: this page says what changed on High Desert, newest first, with a feed to follow. A dot on its link in Start and More says when there is something new." },
  { date: "2026-12-24", kind: "fixed", text: "On a weak phone signal, the station plays a little behind instead of jumping ahead after every stall, so a show no longer skips like a scratched CD.", asked: "reported" },
  { date: "2026-12-22", kind: "fixed", text: "On a phone, the sleep timer is back on screen in the player, its minutes box is wide enough to read, and it scrolls into view when you open it." },
  { date: "2026-12-22", kind: "fixed", text: "On a phone, the Now Playing and More sheets are solid, so the page behind no longer shows through. More has a Close button." },
  { date: "2026-12-22", kind: "fixed", text: "On a phone, the bottom of the player sits above the tab bar instead of under it." },
  { date: "2026-12-21", kind: "better", text: "Phones get one layout in both looks: a tab bar along the bottom, shows as cards, one player and the phone lines in a sheet. A phone turned on its side gets it too." },
  { date: "2026-12-21", kind: "better", text: "Every button and link on a phone is big enough for a fingertip, the links inside sentences included." },
  { date: "2026-12-21", kind: "fixed", text: "Long show titles wrap instead of being cut off, on the dial, in Tonight's log, in Up next and on the Live card." },
  { date: "2026-12-21", kind: "better", text: "Show pages on a phone read as tabs and cards, with a short intro and Listen now." },
  { date: "2026-12-21", kind: "fixed", text: "The Library says it is loading while it fills, instead of No episodes, and shows the swipe tip only once." },
  { date: "2026-12-21", kind: "new", text: "The Request Line can remind you: a calendar alarm 10 minutes before tonight's request hour, with a link to Live." },
  { date: "2026-12-21", kind: "better", text: "Live on a desktop has the same one big Listen live button as a phone, right under the show." },
  { date: "2026-12-21", kind: "better", text: "With reduced motion turned on, a long title on the on-air strip wraps to two lines instead of scrolling." },
  { date: "2026-12-20", kind: "better", text: "Easier reading: the pixel font is kept for titles and window bars, and everything else is in a clean, plain font." },
  { date: "2026-12-20", kind: "better", text: "In the Win98 look, show pages, Tonight and the Request Line open over the site's own taskbar, so it all feels like one place." },
  { date: "2026-12-17", kind: "better", text: "Show pages have one player of their own: Play, a bar you can drag, the length, and 30-second steps." },
  { date: "2026-12-17", kind: "better", text: "The Library is built around the list: one toolbar row for search, show, sort, topic, filters and List or Dial, with the list right under it." },
  { date: "2026-12-17", kind: "better", text: "One slim bar with icons along the bottom of a phone in both looks, with the player sitting right on it." },
  { date: "2026-12-17", kind: "fixed", text: "Listening now means people actually playing a show, so the station's counts read true." },
  { date: "2026-12-15", kind: "better", text: "Supporter badges are little pixel icons, a saucer for Area 51 and a hole for Mel's Hole, the same in both looks." },
  { date: "2026-12-07", kind: "new", text: "Sync with another device: a free sync code, as a QR code or a link, carries your favorites, ratings and places to your phone or another computer. Find it in Start, or on the Stats page under You." },
  { date: "2026-12-07", kind: "better", text: "Fourteen shows now play a cleaner copy found elsewhere on archive.org, and the original is still there if that copy fails." },
  { date: "2026-12-07", kind: "new", text: "Ramona Bell's Christmas Eve show from 1997 airs on the station on Christmas Eve." },
  { date: "2026-12-07", kind: "fixed", text: "The site only says archive.org is down when it really is: the check now asks for a real show file." },
  { date: "2026-12-06", kind: "new", text: "Send feedback: a small form in Help, More and About that comes straight to us." },
  { date: "2026-12-06", kind: "new", text: "Rate and favorite the show on the air, right from Live.", asked: "asked" },
  { date: "2026-12-06", kind: "new", text: "Missed last night? A link near the top of Live opens last night's log, with every show ready to play from the start.", asked: "asked" },
  { date: "2026-12-06", kind: "new", text: "Less of this guest, on Live: when three listeners turn a guest down, that guest's shows wait behind the other fan favorites." },
  { date: "2026-12-06", kind: "fixed", text: "If Level starts making the sound skip, it switches itself off and says so.", asked: "reported" },
  { date: "2026-12-05", kind: "new", text: "Supporters have their own Stats tab, drawn as the show's call board: the Area 51 line, Mel's Hole, the Wild Card line and First-Time Callers." },
  { date: "2026-12-05", kind: "fixed", text: "The live count never drops to 0 because of a failed check, and the phone lines wait for the real number." },
  { date: "2026-12-04", kind: "fixed", text: "Moving from www.highdesert.space to highdesert.space brings your library with you, Safari included." },
  { date: "2026-11-27", kind: "new", text: "The Stats page's Station tab: the crowd tonight against a usual night, the week's most played shows, and the shows people hear all the way to the end." },
  { date: "2026-11-15", kind: "new", text: "Level, a switch in the player on computers and Android phones, evens out a show's loud and quiet parts as you listen." },
  { date: "2026-10-29", kind: "new", text: "The seasons: Halloween, Thanksgiving and winter colors, and the station airs the holiday shows in their season." },
  { date: "2026-10-14", kind: "new", text: "The Request Line: listeners nominate and vote on the show the station plays every night." },
  { date: "2026-10-12", kind: "new", text: "Two looks: Win98 and Night. Pick yours in Display, and the site remembers it on that device." },
  { date: "2026-10-12", kind: "new", text: "Every show has its own page you can share, down to the second with Share this moment, and Tonight shows each day's program." },
  { date: "2026-10-09", kind: "new", text: "Supporters: a thank-you board on the Stats page, first name and last initial only." },
  { date: "2026-09-25", kind: "new", text: "High Desert Live: one station, 24 hours a day, that everyone hears at the same second, with the phone lines beside it to call in." },
  { date: "2026-09-25", kind: "new", text: "When archive.org goes down, the shows we keep a copy of still play from our own mirror, and the site tells you which ones." },
];

/** The newest date in the log: the dot on the menu link compares against it. */
export const LOG_LATEST = LOG[0].date;

/** The log by day, newest day first, each day's entries in file order. */
export function logByDay(log: readonly LogEntry[] = LOG): { date: string; entries: LogEntry[] }[] {
  const days: { date: string; entries: LogEntry[] }[] = [];
  for (const e of log) {
    const last = days[days.length - 1];
    if (last && last.date === e.date) last.entries.push(e);
    else days.push({ date: e.date, entries: [e] });
  }
  return days;
}

/** "December 22, 2026" (UTC: the dates are days, not instants). */
export function dayLabel(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" });
}

/** An entry as one line of text: its words, then who asked. */
export function entryText(e: LogEntry): string {
  return e.asked ? `${e.text} ${ASKED_LABEL[e.asked]}` : e.text;
}
