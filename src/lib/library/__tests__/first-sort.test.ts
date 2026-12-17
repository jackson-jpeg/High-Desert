import { describe, it, expect } from "vitest";
import { firstSort, NEW_VISITOR_SORT } from "@/lib/library/first-sort";

describe("firstSort", () => {
  it("a new visitor (nothing stored, no history) opens on Most played", () => {
    expect(NEW_VISITOR_SORT).toBe("played");
    expect(firstSort({ stored: null, hasHistory: false })).toBe("played");
  });

  it("a browser with history and nothing stored keeps the default", () => {
    expect(firstSort({ stored: null, hasHistory: true })).toBeNull();
  });

  it("a stored sort always wins", () => {
    expect(firstSort({ stored: "name", hasHistory: false })).toBe("name");
    expect(firstSort({ stored: "date", hasHistory: false })).toBe("date");
    expect(firstSort({ stored: "rated", hasHistory: true })).toBe("rated");
  });
});
