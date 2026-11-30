import { describe, it, expect } from "vitest";
import { canBeRandomShow } from "../random-show";
import { REMOVED_FROM_CATALOG } from "../removed-episodes";

/** Random Show: a catalog show from archive.org, never a pulled one or a local file. */
describe("canBeRandomShow", () => {
  it("takes a catalog show", () => {
    expect(canBeRandomShow({ fileHash: "archive:coll:show.mp3" })).toBe(true);
  });
  it("refuses a show pulled from the catalog", () => {
    const pulled = [...REMOVED_FROM_CATALOG.keys()][0];
    expect(pulled).toBeTruthy();
    expect(canBeRandomShow({ fileHash: pulled })).toBe(false);
  });
  it("refuses a local file and nothing at all", () => {
    expect(canBeRandomShow({ fileHash: "local:abc123" })).toBe(false);
    expect(canBeRandomShow(null)).toBe(false);
    expect(canBeRandomShow(undefined)).toBe(false);
  });
});
