/**
 * Listeners who chipped in, thanked on /stats (2026-10-09). First name and
 * last initial only: a full name is never written here, so it never reaches
 * the repo or the page. A new supporter goes at the top (the list is newest
 * first); a second gift from someone already here goes into their `gifts`.
 *
 * Tiers come from the sum of a person's gifts (2026-11-22; the show's lines
 * since 2026-12-05, Jackson's approval of 2026-11-30).
 */
export interface Supporter {
  /** "Rachel B.": a first name and an initial with its period. */
  name: string;
  /** Each gift, whole US dollars. */
  gifts: readonly number[];
}

export const SUPPORTERS: readonly Supporter[] = [
  { name: "Nibiki", gifts: [100] },
  { name: "Cheryl O.", gifts: [5] },
  { name: "Joseph K.", gifts: [50, 5] },
  { name: "Austin M.", gifts: [5] },
  { name: "Alexandra M.", gifts: [15] },
  { name: "Rachel B.", gifts: [10] },
  { name: "Craig A.", gifts: [5] },
];

/**
 * Supporters thanked by their listener username instead of a first name and
 * initial, because that is the name they gave (Nibiki, 2026-12-17, the lead:
 * "show the username only, never a real name"). Exact names only.
 */
export const USERNAMES: ReadonlySet<string> = new Set(["Nibiki"]);

export type TierId = "area51" | "mels-hole" | "wild-card" | "first-time";

export interface Tier {
  id: TierId;
  name: string;
  /** The least total, in whole dollars, that reaches this tier. */
  min: number;
}

/**
 * Highest first (Jackson, 2026-11-30): the show's own lines. `scripts/donor-shoutout.mjs`
 * keeps a copy, held equal by its test.
 */
export const TIERS: readonly Tier[] = [
  { id: "area51", name: "Area 51 Caller", min: 100 },
  { id: "mels-hole", name: "Mel's Hole", min: 50 },
  { id: "wild-card", name: "Wild Card Line", min: 10 },
  { id: "first-time", name: "First-Time Caller", min: 0 },
];

/** The top line, the one worth reaching for. */
export const TOP_TIER: Tier = TIERS[0];

/**
 * What each line gets, in one short line each, listener copy (no em dashes).
 * Only perks that exist: a new one is listed the day it ships.
 */
export const PERKS: Readonly<Partial<Record<TierId, string>>> = {
  area51: "Your own thank-you on the air, read before anyone else's, one show a month you pick for the station's 8 PM request, and an Area 51 badge by your name in the phone lines (tell us your chat name).",
  "mels-hole": "A special thank-you on the air, in a sentence of its own, and a Mel's Hole badge by your name in the phone lines (tell us your chat name).",
};

/** Everything this person has given. */
export function totalOf(s: Supporter): number {
  return s.gifts.reduce((sum, g) => sum + g, 0);
}

/** The highest tier the total reaches. */
export function tierOf(s: Supporter): Tier {
  const total = totalOf(s);
  return TIERS.find((t) => total >= t.min) ?? TIERS[TIERS.length - 1];
}

/** Every tier, highest first, with its people in the list's own order (newest first); a tier may be empty. */
export function lines(supporters: readonly Supporter[]): { tier: Tier; supporters: Supporter[] }[] {
  return TIERS.map((tier) => ({ tier, supporters: supporters.filter((s) => tierOf(s).id === tier.id) }));
}

/** People by tier, highest first. Empty tiers are left out. */
export function groupByTier(supporters: readonly Supporter[]): { tier: Tier; supporters: Supporter[] }[] {
  return lines(supporters).filter((g) => g.supporters.length > 0);
}

/** The highest tier anyone holds, with its people; null with nobody. */
export function topHeld(supporters: readonly Supporter[]): { tier: Tier; supporters: Supporter[] } | null {
  return groupByTier(supporters)[0] ?? null;
}

/** "$100 or more", or "Any amount" for the first line. */
export function tierThreshold(t: Tier): string {
  return t.min > 0 ? `$${t.min} or more` : "Any amount";
}

/** "Area 51 Caller, $100 or more. Mel's Hole, $50 or more. Wild Card Line, $10 or more. First-Time Caller, any amount." */
export function tierLine(): string {
  return TIERS.map((t) => `${t.name}, ${t.min > 0 ? `$${t.min} or more` : "any amount"}.`).join(" ");
}

/** The Supporters tab's own URL (the on-air thank-you points here). */
export const SUPPORTERS_PATH = "/stats/supporters";

export const VENMO_HANDLE = "sanger";
export const VENMO_URL = `https://venmo.com/u/${VENMO_HANDLE}`;

/** PayPal (2026-11-08): Venmo is US-only, and the listeners are not. */
export const PAYPAL_HANDLE = "JacksonSanger";
export const PAYPAL_URL = `https://www.paypal.me/${PAYPAL_HANDLE}`;
