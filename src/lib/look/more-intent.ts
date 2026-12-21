/**
 * Open the app's More sheet, or Display, from a link (2026-12-21, the lead:
 * the Win98 show pages get More on a phone like every other page). The show
 * pages are server HTML without the app shell, so their More sheet lists the
 * places it links to and hands Display and the rest to the app with a
 * one-shot `?more=` the shell reads once and clears.
 */

export const MORE_PARAM = "more";

/** The app's More sheet, over the Library. */
export const MORE_HREF = `/library?${MORE_PARAM}=1`;

/** Display (the look), over the Library. */
export const DISPLAY_HREF = `/library?${MORE_PARAM}=display`;

export type MoreIntent = "sheet" | "display";

/** What a URL's `?more=` asks for; anything else is nothing. */
export function moreIntent(search: string): MoreIntent | null {
  const v = new URLSearchParams(search).get(MORE_PARAM);
  if (v === "1") return "sheet";
  if (v === "display") return "display";
  return null;
}

/** The same search with `more` removed (`""` when nothing is left). */
export function withoutMore(search: string): string {
  const p = new URLSearchParams(search);
  p.delete(MORE_PARAM);
  const s = p.toString();
  return s ? `?${s}` : "";
}
