import { describe, it, expect } from "vitest";
import {
  DEFAULT_LIBRARY_STATE,
  changedStateParams,
  hasOneShotParams,
  libraryIntentHref,
  libraryStateFrom,
  librarySearchFor,
  parseLibraryIntent,
  withoutOneShotParams,
  MAX_FILTER_LENGTH,
  type LibraryUrlState,
} from "@/lib/library/intents";

/**
 * The Library's state in the address bar (2026-11-30): view, search, sort,
 * show tab, dial year, filters and favourites stay in the URL so a view can
 * be shared; one-shot actions are still cleared. Parsing stays strict and
 * silent.
 */

const parse = (qs: string) => parseLibraryIntent(new URLSearchParams(qs));
const state = (over: Partial<LibraryUrlState>): LibraryUrlState => ({ ...DEFAULT_LIBRARY_STATE, ...over });

describe("the state parameters", () => {
  it("reads Jackson's example", () => {
    expect(parse("view=dial&year=1997&q=mel")).toEqual({ view: "dial", year: 1997, q: "mel" });
  });

  it("reads tab, year, the filters and favourites", () => {
    expect(parse("tab=dreamland&category=UFOs%20%26%20Aliens&guest=Whitley%20Strieber&series=Mel%27s%20Hole&fav=1")).toEqual({
      tab: "dreamland",
      category: "UFOs & Aliens",
      guest: "Whitley Strieber",
      series: "Mel's Hole",
      fav: true,
    });
  });

  it("ignores what they cannot be", () => {
    expect(parse("tab=all")).toEqual({});
    expect(parse("tab=Coast")).toEqual({});
    expect(parse("year=97")).toEqual({});
    expect(parse("year=1897")).toEqual({});
    expect(parse("year=2097")).toEqual({});
    expect(parse("year=1997.5")).toEqual({});
    expect(parse("fav=true")).toEqual({});
    expect(parse("guest=%20%20")).toEqual({});
    expect(parse(`guest=${"a".repeat(MAX_FILTER_LENGTH + 1)}`)).toEqual({});
    expect(parse("category=a%00b")).toEqual({});
    // A bad value does not spoil a good one beside it.
    expect(parse("year=bogus&tab=special")).toEqual({ tab: "special" });
  });

  it("round-trips through libraryIntentHref", () => {
    const intent = { tab: "coast" as const, year: 1995, guest: "Richard C. Hoagland", fav: true as const };
    expect(parse(libraryIntentHref(intent).split("?")[1])).toEqual(intent);
  });
});

describe("one-shot parameters", () => {
  it("are cleared, and the state is kept", () => {
    expect(hasOneShotParams(new URLSearchParams("view=dial&q=mel"))).toBe(false);
    expect(hasOneShotParams(new URLSearchParams("shuffle=bogus"))).toBe(true);
    expect(withoutOneShotParams("shuffle=coast&q=mel&scroll=current&viewer")).toBe("?q=mel&viewer=");
    expect(withoutOneShotParams("show=a--b&t=30")).toBe("");
  });
});

describe("librarySearchFor / libraryStateFrom", () => {
  it("writes nothing for the defaults: a plain visit stays /library", () => {
    expect(librarySearchFor("", DEFAULT_LIBRARY_STATE)).toBe("");
  });

  it("writes the state in a fixed order after anything else, and reads it back", () => {
    const s = state({ view: "dial", q: " mel ", sort: "played", tab: "coast", year: 1997, guest: "Art Bell", fav: true });
    const qs = librarySearchFor("viewer=&q=old&tab=dreamland", s);
    expect(qs).toBe("viewer=&view=dial&q=mel&sort=played&tab=coast&year=1997&guest=Art+Bell&fav=1");
    expect(libraryStateFrom(new URLSearchParams(qs))).toEqual({ ...s, q: "mel" });
  });

  it("writes the year only in Dial", () => {
    expect(librarySearchFor("", state({ view: "list", year: 1997 }))).toBe("");
    expect(librarySearchFor("", state({ view: "dial", year: 1997 }))).toBe("view=dial&year=1997");
  });

  it("an absent parameter is its default (what Back applies)", () => {
    expect(libraryStateFrom(new URLSearchParams(""))).toEqual(DEFAULT_LIBRARY_STATE);
    expect(libraryStateFrom(new URLSearchParams("tab=bogus&q=x"))).toEqual(state({ q: "x" }));
  });

  it("names which state parameters changed", () => {
    expect(changedStateParams("q=me", "q=mel")).toEqual(["q"]);
    expect(changedStateParams("q=mel", "q=mel&tab=coast")).toEqual(["tab"]);
    expect(changedStateParams("viewer=&q=mel", "q=mel")).toEqual([]);
  });
});
