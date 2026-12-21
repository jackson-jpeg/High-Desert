/**
 * The Library's one toolbar row (views plan batch 1, Jackson 2026-11-30):
 * search, the show picker, the sort menu, the topics menu, Filters. Each menu
 * is a native select, so a phone gets its own picker and a keyboard its own
 * keys; this module says what each one offers and what its value is.
 *
 * Pure, so the menus can be held to the filters they drive without a DOM
 * (src/lib/library/__tests__/toolbar-options.test.ts).
 */

import type { MoodFilter } from "@/lib/library/facets";
import type { ShowFilter, SortMode } from "@/lib/library/filter-episodes";
import { isNumericSort, sortLabel } from "@/lib/library/sort-keys";

export interface MenuOption<V extends string = string> {
  value: V;
  label: string;
}

/** The shows, by their full names (the picker is wide enough for them). */
export const SHOW_OPTIONS: readonly MenuOption<ShowFilter>[] = [
  { value: "all", label: "All shows" },
  { value: "coast", label: "Coast to Coast AM" },
  { value: "dreamland", label: "Dreamland" },
  { value: "special", label: "Specials" },
  { value: "unknown", label: "Uncategorized" },
];

/**
 * The show picker's entries: every show the library holds, with how many.
 * "All shows" is always there; a show with no episodes is not offered unless
 * it is the one chosen (an address can name it), so the select never shows a
 * value it lacks.
 */
export function showOptions(counts: ReadonlyMap<ShowFilter, number>, current: ShowFilter): MenuOption<ShowFilter>[] {
  return SHOW_OPTIONS.filter((o) => o.value === "all" || o.value === current || (counts.get(o.value) ?? 0) > 0).map((o) => {
    const n = counts.get(o.value);
    return n ? { value: o.value, label: `${o.label} (${n.toLocaleString("en-US")})` } : o;
  });
}

/** Every order the Library offers, in the order the View menu lists them. */
export const SORT_MENU: readonly SortMode[] = [
  "date", "date-asc", "name", "guest", "recent", "progress", "played", "rated", "my-plays", "my-rating",
];

const PLAIN_SORT_LABELS: Record<Exclude<SortMode, "played" | "rated" | "my-plays" | "my-rating">, string> = {
  date: "Newest first",
  "date-asc": "Oldest first",
  name: "Title, A to Z",
  guest: "Guest, A to Z",
  recent: "Recently played",
  progress: "In progress",
};

/** A sort's name in the menu. The numeric ones read `sortLabel` (whose numbers they are). */
export function sortMenuLabel(mode: SortMode): string {
  return isNumericSort(mode) ? sortLabel(mode) : PLAIN_SORT_LABELS[mode];
}

export const SORT_OPTIONS: readonly MenuOption<SortMode>[] = SORT_MENU.map((value) => ({ value, label: sortMenuLabel(value) }));

/** The topics menu's value when nothing is chosen. */
export const ALL_TOPICS = "";

/** A topic's value: `notable`, `favorite`, or `category:<name>`. */
export function topicValueOf(m: MoodFilter): string {
  return m.kind === "category" ? `category:${m.category}` : m.kind;
}

export interface TopicState {
  search: string;
  categoryFilter: string | null;
  favoritesOnly: boolean;
}

/**
 * What the topics menu shows as chosen. Notable is a search (`has:notable`),
 * Favorites the favourites filter, a category the category filter; anything
 * else is "All topics". Notable and Favorites come first, as the chips did.
 */
export function currentTopic(s: TopicState): string {
  if (s.search === "has:notable") return "notable";
  if (s.favoritesOnly) return "favorite";
  if (s.categoryFilter) return `category:${s.categoryFilter}`;
  return ALL_TOPICS;
}

/**
 * The topics menu's entries. A category chosen elsewhere (the Filters panel,
 * an address) that is not among the top ones is added, so the menu says what
 * the list is filtered by rather than "All topics".
 */
export function topicOptions(moods: readonly MoodFilter[], current: string): MenuOption[] {
  const opts: MenuOption[] = [{ value: ALL_TOPICS, label: "All topics" }];
  for (const m of moods) opts.push({ value: topicValueOf(m), label: m.label });
  if (current && !opts.some((o) => o.value === current) && current.startsWith("category:")) {
    opts.push({ value: current, label: current.slice("category:".length) });
  }
  return opts;
}

export interface TopicSetters {
  setSearch: (q: string) => void;
  setCategoryFilter: (c: string | null) => void;
  setFavoritesOnly: (on: boolean) => void;
}

/**
 * Choose a topic. One at a time, as the chips were: each clears the other two.
 * "All topics" clears all three, but leaves a search the listener typed alone
 * (only `has:notable` is the menu's own).
 */
export function applyTopic(value: string, state: TopicState, set: TopicSetters): void {
  const clearSearch = () => {
    if (state.search === "has:notable") set.setSearch("");
  };
  if (value === "notable") {
    set.setSearch("has:notable");
    set.setCategoryFilter(null);
    set.setFavoritesOnly(false);
  } else if (value === "favorite") {
    clearSearch();
    set.setCategoryFilter(null);
    set.setFavoritesOnly(true);
  } else if (value.startsWith("category:")) {
    clearSearch();
    set.setCategoryFilter(value.slice("category:".length));
    set.setFavoritesOnly(false);
  } else {
    clearSearch();
    set.setCategoryFilter(null);
    set.setFavoritesOnly(false);
  }
}

/** Which toolbar menu a phone face is for. */
export type MenuKind = "show" | "sort" | "topic";

const SHORT_SHOW: Record<ShowFilter, string> = {
  all: "All shows",
  coast: "Coast to Coast",
  dreamland: "Dreamland",
  special: "Specials",
  unknown: "Other",
};

const SHORT_SORT: Record<SortMode, string> = {
  date: "Newest",
  "date-asc": "Oldest",
  name: "Title A to Z",
  guest: "Guest A to Z",
  recent: "Recent",
  progress: "In progress",
  played: "Most played",
  rated: "Top rated",
  "my-plays": "My plays",
  "my-rating": "My rating",
};

/**
 * What a phone's menu face says for the chosen entry (2026-12-21: at 375 px
 * the full names were cut to "All sho..." and "Most pl..."). Short, so all
 * three fit on one line, and never cut: the face wraps to a second row of
 * menus before it would clip. The native picker still lists the full names.
 */
export function shortMenuLabel(kind: MenuKind, option: MenuOption | undefined): string {
  if (!option) return "";
  if (kind === "show") return SHORT_SHOW[option.value as ShowFilter] ?? option.label;
  if (kind === "sort") return SHORT_SORT[option.value as SortMode] ?? option.label;
  // A topic: the first half of a "This & That" category.
  return option.label.split(" & ")[0];
}
