import { SORT_MODES, type ShowFilter, type SortMode } from "@/lib/library/filter-episodes";
import { parseMomentSeconds } from "@/lib/shows/share";

/**
 * The Library's address bar (HD-013, and since 2026-11-30 its state too).
 *
 * Two kinds of parameter live here.
 *
 * **State** stays in the address bar, so a filtered view or a dial year can
 * be shared and Back undoes a change (useLibraryUrlState). The Library writes
 * it as the listener changes things: a push for a discrete change (view,
 * tab, sort, year, a filter), a debounced replace while typing in the search
 * box, a replace when the dial is dragged into another year. Back/forward
 * (popstate) re-reads the whole state: an absent parameter is its default.
 * Defaults are never written, so a plain visit stays `/library`.
 *
 *   /library?view=dial          list | dial (the radio dial as a Library mode,
 *                               in both looks: src/lib/look/nav.ts)
 *   /library?q=ghost%20to%20ghost   the search box
 *   /library?sort=played        any SortMode (SORT_MODES); written only once
 *                               the listener picks one (a remembered or first
 *                               sort is not put in the URL)
 *   /library?tab=coast          the show tab: coast | dreamland | special |
 *                               unknown (`show` is a show key, below)
 *   /library?year=1997          the dial's year (written in Dial only)
 *   /library?category=…&guest=…&series=…   the browse filters
 *   /library?fav=1              favourites only
 *
 * e.g. `/library?view=dial&year=1997&q=mel`.
 *
 * **One-shot actions** are read once and cleared with a replace, so a reload
 * does not do them again:
 *
 *   /library?shuffle=coast      all | coast | dreamland | special
 *   /library?scroll=current
 *   /library?show=<communityKey>   open that show's detail (a show page's
 *                                  "Open in High Desert", docs/show-pages.md)
 *   /library?show=<key>&t=<s>      ...and play it from that second (a shared
 *                                  moment's "Open in High Desert"); `t` means
 *                                  nothing without `show`
 *   /library?resume=<communityKey> start that show where it was left (the
 *                                  welcome page's Continue listening, which
 *                                  has no player of its own)
 *
 * They used to be window events, and the library page was their only
 * listener: fired from the menu bar, the command palette or the mobile sheet
 * on /stats, they went nowhere. Carried in the URL, an intent arrives *with*
 * the page. Callers always navigate to the intent URL, on /library as well:
 * push from another route, replace on /library itself
 * (useOpenLibraryIntent). A state parameter arriving that way (or on the
 * first load) is merged into the Library's state; one it lacks is left as it
 * was. Only Back/forward replaces the whole state.
 *
 * Parsing is strict and silent: an unknown value is ignored, not guessed at —
 * a hand-edited or stale URL must not shuffle something the listener did not
 * ask for.
 */

export const SHUFFLE_SCOPES = ["all", "coast", "dreamland", "special"] as const;
export type ShuffleScope = (typeof SHUFFLE_SCOPES)[number];

/** How the library browses: the list, or the radio dial (preview looks only). */
export const LIBRARY_VIEWS = ["list", "dial"] as const;
export type LibraryView = (typeof LIBRARY_VIEWS)[number];

export interface LibraryIntent {
  sort?: SortMode;
  shuffle?: ShuffleScope;
  /** Search box text. Trimmed; empty is no intent. */
  q?: string;
  scroll?: "current";
  /** A show's community key (src/lib/utils/community-key.ts): select it and bring it into view. */
  show?: string;
  /** With `show`: play it from this second (a shared moment, src/lib/shows/share.ts). */
  t?: number;
  view?: LibraryView;
  /** A show's community key: play it from its saved position (the ordinary start path). */
  resume?: string;
  /** The show tab (never "all": that is the default, written as nothing). */
  tab?: LibraryTab;
  /** The dial's year. */
  year?: number;
  category?: string;
  guest?: string;
  series?: string;
  /** Favourites only. */
  fav?: true;
}

/** The show tabs a URL can name. "all" is the default and never written. */
export const LIBRARY_TABS = ["coast", "dreamland", "special", "unknown"] as const;
export type LibraryTab = (typeof LIBRARY_TABS)[number];

/** Long enough for any guest, category or series name; bounds a pasted URL. */
export const MAX_FILTER_LENGTH = 120;

/** The years the catalog could hold (Art Bell's shows run 1988 to 2015). */
const YEAR_PATTERN = /^(19[89]\d|20[0-2]\d)$/;

/** The Library's state: kept in the address bar, written by useLibraryUrlState. In write order. */
export const STATE_PARAMS = ["view", "q", "sort", "tab", "year", "category", "guest", "series", "fav"] as const;

/** Actions: read once, then cleared with a replace. */
export const ONE_SHOT_PARAMS = ["shuffle", "scroll", "show", "t", "resume"] as const;

/** The query parameters this module owns. Anything else in the URL is left alone. */
export const INTENT_PARAMS = ["sort", "shuffle", "q", "scroll", "show", "t", "view", "resume", "tab", "year", "category", "guest", "series", "fav"] as const;

/**
 * A community key as `communityKey()` builds one: the collection, `--`, the
 * file name with everything but letters, digits, `_` and `-` replaced, at most
 * 120 characters. Anything else is not a show this catalog could hold.
 */
export const SHOW_KEY_PATTERN = /^[A-Za-z0-9._-]{1,100}--[A-Za-z0-9_-]{1,120}$/;

/** Long enough for any real search; bounds what a pasted URL can put in the box. */
export const MAX_QUERY_LENGTH = 200;

interface ParamReader {
  get(name: string): string | null;
}

export function parseLibraryIntent(params: ParamReader): LibraryIntent {
  const intent: LibraryIntent = {};

  const sort = params.get("sort");
  if (sort !== null && (SORT_MODES as readonly string[]).includes(sort)) intent.sort = sort as SortMode;

  const shuffle = params.get("shuffle");
  if (shuffle !== null && (SHUFFLE_SCOPES as readonly string[]).includes(shuffle)) {
    intent.shuffle = shuffle as ShuffleScope;
  }

  const q = params.get("q")?.trim();
  if (q) intent.q = q.slice(0, MAX_QUERY_LENGTH);

  if (params.get("scroll") === "current") intent.scroll = "current";

  const show = params.get("show");
  if (show !== null && SHOW_KEY_PATTERN.test(show)) {
    intent.show = show;
    const t = parseMomentSeconds(params.get("t"));
    if (t !== null) intent.t = t;
  }
  const view = params.get("view");
  if (view !== null && (LIBRARY_VIEWS as readonly string[]).includes(view)) intent.view = view as LibraryView;
  const resume = params.get("resume");
  if (resume !== null && SHOW_KEY_PATTERN.test(resume)) intent.resume = resume;

  const tab = params.get("tab");
  if (tab !== null && (LIBRARY_TABS as readonly string[]).includes(tab)) intent.tab = tab as LibraryTab;
  const year = params.get("year");
  if (year !== null && YEAR_PATTERN.test(year)) intent.year = Number(year);
  for (const key of ["category", "guest", "series"] as const) {
    const v = filterValue(params.get(key));
    if (v !== null) intent[key] = v;
  }
  if (params.get("fav") === "1") intent.fav = true;

  return intent;
}

/** A guest, category or series name from the URL: trimmed, bounded, no control characters. */
function filterValue(raw: string | null): string | null {
  const v = raw?.trim();
  if (!v || v.length > MAX_FILTER_LENGTH || /[\u0000-\u001f\u007f]/.test(v)) return null;
  return v;
}

export function hasIntent(intent: LibraryIntent): boolean {
  return (
    intent.sort !== undefined ||
    intent.shuffle !== undefined ||
    intent.q !== undefined ||
    intent.scroll !== undefined ||
    intent.show !== undefined ||
    intent.view !== undefined ||
    intent.resume !== undefined ||
    intent.tab !== undefined ||
    intent.year !== undefined ||
    intent.category !== undefined ||
    intent.guest !== undefined ||
    intent.series !== undefined ||
    intent.fav !== undefined
  );
}

/** Any intent parameter present at all, valid or not — it still needs clearing. */
export function hasIntentParams(params: ParamReader): boolean {
  return INTENT_PARAMS.some((p) => params.get(p) !== null);
}

/** `/library?…` for an intent. Parameters in INTENT_PARAMS order, so equal intents make equal URLs. */
export function libraryIntentHref(intent: LibraryIntent): string {
  const params = new URLSearchParams();
  if (intent.sort) params.set("sort", intent.sort);
  if (intent.shuffle) params.set("shuffle", intent.shuffle);
  if (intent.q?.trim()) params.set("q", intent.q.trim());
  if (intent.scroll) params.set("scroll", intent.scroll);
  if (intent.show) params.set("show", intent.show);
  if (intent.show && intent.t != null && Number.isInteger(intent.t) && intent.t >= 0) params.set("t", String(intent.t));
  if (intent.view) params.set("view", intent.view);
  if (intent.resume) params.set("resume", intent.resume);
  if (intent.tab) params.set("tab", intent.tab);
  if (intent.year) params.set("year", String(intent.year));
  if (intent.category) params.set("category", intent.category);
  if (intent.guest) params.set("guest", intent.guest);
  if (intent.series) params.set("series", intent.series);
  if (intent.fav) params.set("fav", "1");
  const qs = params.toString();
  return qs ? `/library?${qs}` : "/library";
}

/** The current query string minus the intent parameters (e.g. `?viewer` survives). */
export function withoutIntentParams(search: string): string {
  const params = new URLSearchParams(search);
  for (const p of INTENT_PARAMS) params.delete(p);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

/** Any one-shot parameter present at all, valid or not: it still needs clearing. */
export function hasOneShotParams(params: ParamReader): boolean {
  return ONE_SHOT_PARAMS.some((p) => params.get(p) !== null);
}

/** The current query string minus the one-shot parameters; the state stays. */
export function withoutOneShotParams(search: string): string {
  const params = new URLSearchParams(search);
  for (const p of ONE_SHOT_PARAMS) params.delete(p);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

/** The Library's whole shareable state, as useLibraryUrlState writes and Back restores it. */
export interface LibraryUrlState {
  view: LibraryView;
  /** The search box. Written trimmed. */
  q: string;
  /** Null: the listener has not picked a sort, so the URL names none. */
  sort: SortMode | null;
  tab: ShowFilter;
  /** The dial's year; written only in Dial. */
  year: number | null;
  category: string | null;
  guest: string | null;
  series: string | null;
  fav: boolean;
}

export const DEFAULT_LIBRARY_STATE: LibraryUrlState = {
  view: "list",
  q: "",
  sort: null,
  tab: "all",
  year: null,
  category: null,
  guest: null,
  series: null,
  fav: false,
};

/**
 * The whole state a URL describes, defaults for whatever it lacks: what
 * Back/forward applies. Strict like parseLibraryIntent (it is built on it).
 */
export function libraryStateFrom(params: ParamReader): LibraryUrlState {
  const i = parseLibraryIntent(params);
  return {
    view: i.view ?? "list",
    q: i.q ?? "",
    sort: i.sort ?? null,
    tab: i.tab ?? "all",
    year: i.year ?? null,
    category: i.category ?? null,
    guest: i.guest ?? null,
    series: i.series ?? null,
    fav: i.fav ?? false,
  };
}

/**
 * `search` (with or without "?") with its state parameters set to `state`,
 * in STATE_PARAMS order after everything else, defaults left out. Anything
 * else in the URL (`?viewer`, a one-shot not yet cleared) is kept. Returns
 * the query string without "?" ("" for none), as URLSearchParams spells it,
 * so two equal states give equal strings.
 */
export function librarySearchFor(search: string, state: LibraryUrlState): string {
  const params = new URLSearchParams(search);
  for (const p of STATE_PARAMS) params.delete(p);
  if (state.view !== "list") params.set("view", state.view);
  const q = state.q.trim().slice(0, MAX_QUERY_LENGTH);
  if (q) params.set("q", q);
  if (state.sort) params.set("sort", state.sort);
  if (state.tab !== "all") params.set("tab", state.tab);
  if (state.view === "dial" && state.year !== null) params.set("year", String(state.year));
  if (state.category) params.set("category", state.category);
  if (state.guest) params.set("guest", state.guest);
  if (state.series) params.set("series", state.series);
  if (state.fav) params.set("fav", "1");
  return params.toString();
}

/** The state parameters whose values differ between two query strings. */
export function changedStateParams(a: string, b: string): string[] {
  const pa = new URLSearchParams(a);
  const pb = new URLSearchParams(b);
  return STATE_PARAMS.filter((p) => pa.get(p) !== pb.get(p));
}
