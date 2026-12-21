"use client";

import type { Episode } from "@/db/schema";
import type { ShowFilter, SortMode } from "@/lib/library/filter-episodes";
import type { LibraryFacets } from "@/lib/library/facets";
import { usePlayerStore } from "@/stores/player-store";
import { toast } from "@/stores/toast-store";
import { SearchBar } from "@/components/library/SearchBar";
import { shuffle } from "@/lib/utils/shuffle";
import { cn } from "@/lib/utils/cn";
import { emit } from "@/lib/events";
import {
  SORT_OPTIONS,
  applyTopic,
  currentTopic,
  shortMenuLabel,
  showOptions,
  topicOptions,
  type MenuKind,
  type MenuOption,
  type TopicSetters,
  type TopicState,
} from "@/lib/library/toolbar-options";

export const SHOW_TABS: { key: ShowFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "coast", label: "Coast to Coast" },
  { key: "dreamland", label: "Dreamland" },
  { key: "special", label: "Specials" },
  { key: "unknown", label: "Uncategorized" },
];

/**
 * One of the toolbar's menus: a native select, so a phone gets its own
 * picker and a keyboard its own keys (a focused select owns the arrows,
 * key-ownership.ts). Named by its label, visually hidden: the chosen entry
 * says what the menu is. A choice other than the first is amber. 44 px tall
 * on a phone, 28 on a desktop.
 *
 * On a phone the select is laid over a face that says the choice in short
 * (shortMenuLabel; 2026-12-21: "All sho..." and "Most pl..." were cut, and
 * the carets hung off the boxes). The select stays the control, at 16 px so
 * iOS does not zoom when it is tapped, transparent over the face; the face is
 * as wide as its words and the row wraps before a face would be cut.
 */
function ToolbarMenu<V extends string>({
  label,
  kind,
  testId,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  kind: MenuKind;
  testId: string;
  value: V;
  options: readonly MenuOption<V>[];
  onChange: (v: V) => void;
  className?: string;
}) {
  const set = value !== options[0]?.value;
  return (
    <label className={cn("hd-lib-menu-wrap relative flex min-w-0", className)}>
      <span className="sr-only">{label}</span>
      <span
        aria-hidden="true"
        data-testid={`${testId}-face`}
        className={cn(
          "hd-lib-menu hd-lib-menu-face md:hidden flex items-center w-full min-h-touch pl-2.5 pr-6 text-hd-body whitespace-nowrap",
          "w98-inset-dark bg-inset-well",
          set ? "hd-lib-menu-set text-desert-amber" : "text-desktop-gray",
        )}
      >
        {shortMenuLabel(kind, options.find((o) => o.value === value))}
      </span>
      <select
        data-testid={testId}
        value={value}
        onChange={(e) => onChange(e.target.value as V)}
        className={cn(
          "hd-lib-menu w-full min-w-0 md:min-h-0 md:h-[28px] pl-2 pr-6 text-hd-16 md:text-hd-11 cursor-pointer truncate appearance-none",
          // A phone: the transparent control over the face.
          "max-md:absolute max-md:inset-0 max-md:h-full max-md:opacity-0",
          "w98-inset-dark bg-inset-well",
          set ? "hd-lib-menu-set text-desert-amber" : "text-desktop-gray",
        )}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <span aria-hidden="true" className="hd-lib-menu-caret pointer-events-none absolute right-2 inset-y-0 flex items-center text-hd-10 text-bevel-dark">
        {"▾"}
      </span>
    </label>
  );
}

/**
 * The Library's one toolbar row (views plan batch 1, Jackson 2026-11-30):
 * search, the show picker, the sort menu, the topics menu and Filters, with
 * the list right under it. One row on a desktop. On a phone the search and
 * List / Dial share the first line and the three menus the second, side by
 * side; nothing scrolls sideways. The DOM order is the phone's; a desktop
 * reorders with `order`, so List / Dial exists once.
 */
export function LibraryToolbar({
  searchBarRef,
  search,
  setSearch,
  allEpisodes,
  visibleEpisodes,
  facets,
  showFacets,
  toggleFacets,
  showFilter,
  onShowTab,
  sortMode,
  onSortChange,
  topic,
  topicSetters,
  trailing,
}: {
  searchBarRef: React.RefObject<HTMLInputElement | null>;
  search: string;
  setSearch: (q: string) => void;
  allEpisodes: Episode[] | undefined;
  visibleEpisodes: Episode[];
  facets: LibraryFacets;
  showFacets: boolean;
  toggleFacets: () => void;
  showFilter: ShowFilter;
  onShowTab: (key: ShowFilter) => void;
  /** The list's order and the sort menu's choice. Absent: no sort menu (the dial has no order to pick). */
  sortMode?: SortMode;
  onSortChange?: (mode: SortMode) => void;
  /** What the topics menu reads and sets: Notable (a search), Favorites, a category. */
  topic?: TopicState;
  topicSetters?: TopicSetters;
  /** The List / Dial switch: beside the search on a phone, the row's end on a desktop. */
  trailing?: React.ReactNode;
}) {
  const hasRows = !!allEpisodes && allEpisodes.length > 0;
  const topicValue = topic ? currentTopic(topic) : "";
  const topics = topic && topicSetters ? topicOptions(facets.moodFilters, topicValue) : [];
  return (
    <div
      data-testid="library-toolbar"
      className="hd-library-toolbar flex flex-wrap items-center gap-1.5 px-3 py-2 flex-shrink-0 md:gap-2 sticky top-0 z-20 bg-midnight/95 backdrop-blur-sm md:static md:bg-transparent md:backdrop-blur-none"
    >
      <SearchBar
        ref={searchBarRef}
        value={search}
        onChange={setSearch}
        resultCount={allEpisodes ? visibleEpisodes.length : undefined}
        guests={facets.searchGuests}
        categories={facets.searchCategories}
        years={facets.searchYears}
        series={facets.searchSeries}
        className="flex-1 min-w-0 md:min-w-[220px] md:order-1"
      />
      {trailing && <div className="flex-shrink-0 md:order-4">{trailing}</div>}
      {hasRows && (
        <div data-testid="library-menus" className="hd-library-menus flex flex-wrap md:flex-nowrap items-center gap-1.5 md:gap-2 min-w-0 basis-full md:basis-auto md:order-2">
          <ToolbarMenu
            label="Show"
            kind="show"
            testId="library-show-menu"
            value={showFilter}
            options={showOptions(facets.showCounts, showFilter)}
            onChange={onShowTab}
            className="flex-auto md:flex-none md:w-[200px]"
          />
          {sortMode && onSortChange && (
            <ToolbarMenu
              label="Sort"
              kind="sort"
              testId="library-sort-menu"
              value={sortMode}
              options={SORT_OPTIONS}
              onChange={onSortChange}
              className="flex-auto md:flex-none md:w-[196px]"
            />
          )}
          {topic && topicSetters && topics.length > 1 && (
            <ToolbarMenu
              label="Topic"
              kind="topic"
              testId="library-topic-menu"
              value={topicValue}
              options={topics}
              onChange={(v) => applyTopic(v, topic, topicSetters)}
              className="flex-auto md:flex-none md:w-[150px]"
            />
          )}
        </div>
      )}
      <div className="hidden md:flex items-center gap-1 flex-shrink-0 md:order-3">
        {visibleEpisodes.length > 0 && (
          <button
            onClick={() => {
              const pool = shuffle(visibleEpisodes);
              const batch = pool.slice(0, 20);
              const store = usePlayerStore.getState();
              store.enqueueMany(batch);
              if (batch[0]) {
                emit("play-episode", batch[0]);
              }
              toast.info(`Shuffling ${batch.length} from ${visibleEpisodes.length} episodes`);
            }}
            className="flex items-center justify-center w-[28px] h-[28px] text-hd-11 text-bevel-dark hover:text-desert-amber cursor-pointer transition-colors-fast flex-shrink-0"
            title="Shuffle filtered episodes"
            aria-label="Shuffle filtered episodes"
          >
            ⇄
          </button>
        )}
        {/* Browse-by-facet toggle. The sidebar itself already existed but was
            unreachable: showFacets was initialised false and all three
            setShowFacets calls passed false, so there was no way to open it.
            It says "Filters" (2026-11-30, Jackson): a bare ☰ read as a menu.
            Its name is its visible word, so a voice command that says what
            it sees ("click Filters") finds it; aria-pressed says open or not.
            The 44 px floor is the phone's, should a look ever show it there. */}
        <button
          type="button"
          data-testid="library-filters-toggle"
          onClick={toggleFacets}
          className={cn(
            "flex items-center justify-center min-h-touch md:min-h-0 md:h-[28px] px-2 text-hd-11 cursor-pointer transition-colors-fast flex-shrink-0 whitespace-nowrap",
            showFacets
              ? "text-desert-amber bg-desert-amber/15 w98-inset-dark"
              : "text-bevel-dark hover:text-desert-amber",
          )}
          title={showFacets ? "Hide filters" : "Filter by guest, category or series"}
          aria-pressed={showFacets}
        >
          Filters
        </button>
      </div>
    </div>
  );
}
