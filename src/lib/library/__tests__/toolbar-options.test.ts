import { describe, it, expect, vi } from "vitest";
import {
  ALL_TOPICS,
  SORT_MENU,
  SORT_OPTIONS,
  applyTopic,
  currentTopic,
  shortMenuLabel,
  showOptions,
  sortMenuLabel,
  topicOptions,
} from "@/lib/library/toolbar-options";
import type { MoodFilter } from "@/lib/library/facets";
import type { ShowFilter } from "@/lib/library/filter-episodes";
import { railHeading, RAIL_HEADINGS, railKind } from "@/lib/library/rail-groups";

/**
 * The Library's toolbar menus (views plan batch 1): what each offers, what
 * it reads as chosen, and what choosing does to the filters.
 */

const moods: MoodFilter[] = [
  { label: "Notable", kind: "notable" },
  { label: "Favorites", kind: "favorite" },
  { label: "UFOs", kind: "category", category: "UFOs & Aliens" },
];

function setters() {
  return { setSearch: vi.fn(), setCategoryFilter: vi.fn(), setFavoritesOnly: vi.fn() };
}

describe("the show menu", () => {
  const counts = new Map<ShowFilter, number>([["all", 1412], ["coast", 1200], ["dreamland", 150], ["special", 62]]);

  it("offers every show the library holds, by its full name, with how many", () => {
    const labels = showOptions(counts, "all").map((o) => o.label);
    expect(labels).toEqual(["All shows (1,412)", "Coast to Coast AM (1,200)", "Dreamland (150)", "Specials (62)"]);
  });

  it("leaves out a show with no episodes, unless it is the one chosen", () => {
    expect(showOptions(counts, "all").map((o) => o.value)).not.toContain("unknown");
    expect(showOptions(counts, "unknown").map((o) => o.value)).toContain("unknown");
  });
});

describe("the sort menu", () => {
  it("offers every order, the community ones saying whose numbers they are", () => {
    expect(SORT_OPTIONS.map((o) => o.value)).toEqual([...SORT_MENU]);
    expect(new Set(SORT_MENU).size).toBe(10);
    expect(sortMenuLabel("played")).toBe("Most played · everyone");
    expect(sortMenuLabel("my-plays")).toBe("My plays");
    expect(sortMenuLabel("date")).toBe("Newest first");
  });

  it("has no em dash in any label", () => {
    for (const o of SORT_OPTIONS) expect(o.label).not.toContain("\u2014");
  });
});

describe("the topics menu", () => {
  it("reads what the list is filtered by: Notable is a search, Favorites a filter, a category a filter", () => {
    expect(currentTopic({ search: "", categoryFilter: null, favoritesOnly: false })).toBe(ALL_TOPICS);
    expect(currentTopic({ search: "has:notable", categoryFilter: null, favoritesOnly: false })).toBe("notable");
    expect(currentTopic({ search: "", categoryFilter: null, favoritesOnly: true })).toBe("favorite");
    expect(currentTopic({ search: "", categoryFilter: "UFOs & Aliens", favoritesOnly: false })).toBe("category:UFOs & Aliens");
    // A search the listener typed is not a topic.
    expect(currentTopic({ search: "lazar", categoryFilter: null, favoritesOnly: false })).toBe(ALL_TOPICS);
  });

  it("offers All topics first, then the chips' topics, and names a category chosen elsewhere", () => {
    expect(topicOptions(moods, ALL_TOPICS).map((o) => o.label)).toEqual(["All topics", "Notable", "Favorites", "UFOs"]);
    const other = topicOptions(moods, "category:Earth Changes");
    expect(other.at(-1)).toEqual({ value: "category:Earth Changes", label: "Earth Changes" });
  });

  it("choosing one clears the other two, as the chips did", () => {
    const state = { search: "", categoryFilter: "UFOs & Aliens", favoritesOnly: false };
    const s1 = setters();
    applyTopic("notable", state, s1);
    expect(s1.setSearch).toHaveBeenCalledWith("has:notable");
    expect(s1.setCategoryFilter).toHaveBeenCalledWith(null);
    expect(s1.setFavoritesOnly).toHaveBeenCalledWith(false);

    const s2 = setters();
    applyTopic("favorite", { search: "has:notable", categoryFilter: null, favoritesOnly: false }, s2);
    expect(s2.setFavoritesOnly).toHaveBeenCalledWith(true);
    expect(s2.setSearch).toHaveBeenCalledWith("");
    expect(s2.setCategoryFilter).toHaveBeenCalledWith(null);

    const s3 = setters();
    applyTopic("category:UFOs & Aliens", { search: "", categoryFilter: null, favoritesOnly: true }, s3);
    expect(s3.setCategoryFilter).toHaveBeenCalledWith("UFOs & Aliens");
    expect(s3.setFavoritesOnly).toHaveBeenCalledWith(false);
  });

  it("All topics clears the topic but never a search the listener typed", () => {
    const s = setters();
    applyTopic(ALL_TOPICS, { search: "lazar", categoryFilter: "UFOs & Aliens", favoritesOnly: false }, s);
    expect(s.setSearch).not.toHaveBeenCalled();
    expect(s.setCategoryFilter).toHaveBeenCalledWith(null);
    expect(s.setFavoritesOnly).toHaveBeenCalledWith(false);
  });
});

describe("the rail's heading", () => {
  it("says what the rail's entries are, plays under Most played", () => {
    expect(railHeading("played")).toBe("Plays");
    expect(railHeading("date")).toBe("Year");
    expect(railHeading("rated")).toBe("Rating");
    // A series filter orders by air date: a year rail.
    expect(railHeading("played", "Mel's Hole")).toBe("Year");
    // No rail, no heading.
    expect(railHeading("progress")).toBeNull();
  });

  it("every rail kind has a short heading that fits the 44 px rail", () => {
    for (const mode of SORT_MENU) {
      const kind = railKind(mode);
      if (!kind) continue;
      const h = RAIL_HEADINGS[kind];
      expect(h, mode).toBeTruthy();
      for (const word of h.split(" ")) expect(word.length, h).toBeLessThanOrEqual(6);
    }
  });
});

describe("a phone's menu faces (2026-12-21: \"All sho...\" and \"Most pl...\" were cut at 375)", () => {
  it("say every show and sort in at most 14 characters, and never the count", () => {
    for (const o of showOptions(new Map([["coast", 900], ["dreamland", 300], ["special", 100], ["unknown", 12]]), "all")) {
      const face = shortMenuLabel("show", o);
      expect(face.length, face).toBeLessThanOrEqual(14);
      expect(face).not.toMatch(/\d/);
    }
    for (const o of SORT_OPTIONS) {
      const face = shortMenuLabel("sort", o);
      expect(face.length, face).toBeLessThanOrEqual(14);
      expect(face).not.toContain("everyone");
    }
    expect(shortMenuLabel("sort", SORT_OPTIONS.find((o) => o.value === "played"))).toBe("Most played");
  });

  it("a topic is the first half of its category's name", () => {
    expect(shortMenuLabel("topic", { value: "category:Paranormal & Ghosts", label: "Paranormal & Ghosts" })).toBe("Paranormal");
    expect(shortMenuLabel("topic", { value: "", label: "All topics" })).toBe("All topics");
  });
});
