// @vitest-environment node
import { describe, it, expect } from "vitest";
import { judgeSurfaces } from "../presence-check.mjs";

/**
 * The live check's judgement, without a browser. The browser half only reads
 * attributes and text; whether it calls a disagreement is decided here.
 */

const s = (surface: string, online: number, listening: number, poll = "4", shown?: number[]) => ({
  surface,
  online,
  listening,
  poll,
  // One count on every surface, "N listening now" (2026-12-22).
  shown: shown ?? [listening],
});

describe("judgeSurfaces", () => {
  it("agrees when every surface shows the same numbers for one poll", () => {
    const r = judgeSurfaces([s("status-bar", 8, 3), s("on-air", 8, 3), s("signal-traffic", 8, 3)]);
    expect(r.verdict).toBe("agree");
  });

  it("the screenshot that started this: 8, 10 and a badge of 7 disagree", () => {
    const r = judgeSurfaces([s("badge", 8, 3, "4", [2]), s("status-bar", 8, 3), s("on-air", 10, 5)]);
    expect(r.verdict).toBe("disagree");
    expect(r.detail).toContain("on-air says 10/5");
    expect(r.detail).toContain("badge displays [2]");
  });

  it("a surface whose text differs from its tag is a disagreement", () => {
    const r = judgeSurfaces([s("status-bar", 8, 3), s("signal-traffic", 8, 3, "4", [8])]);
    expect(r.verdict).toBe("disagree");
  });

  it("surfaces from different polls are re-read, not judged", () => {
    expect(judgeSurfaces([s("status-bar", 8, 3, "4"), s("on-air", 9, 3, "5")]).verdict).toBe("mid-update");
  });

  it("every surface shows the listening count alone, the Live screen included (2026-12-22)", () => {
    for (const name of ["taskbar", "badge", "listeners", "mobile-sheet", "on-air", "live"]) {
      expect(judgeSurfaces([s(name, 17, 7), s("status-bar", 17, 7)]).verdict, name).toBe("agree");
      // ...and one showing the online count instead disagrees.
      expect(judgeSurfaces([s(name, 17, 7, "4", [17]), s("status-bar", 17, 7)]).verdict, name).toBe("disagree");
    }
  });

  it("the Live screen is held to listening, not its station-only tag", () => {
    // Desktop /library and /live: the station figure (data-live 6) is no longer what it shows.
    const live = { ...s("live", 20, 10), live: 6 };
    expect(judgeSurfaces([live, s("status-bar", 20, 10)]).verdict).toBe("agree");
    expect(judgeSurfaces([{ ...live, shown: [6] }, s("status-bar", 20, 10)]).verdict).toBe("disagree");
    // It still has to agree with the others on the tags.
    expect(judgeSurfaces([{ ...live, online: 21 }, s("status-bar", 20, 10)]).verdict).toBe("disagree");
  });

  it("zero listening reads as 0, and agrees", () => {
    expect(judgeSurfaces([s("status-bar", 3, 0), s("badge", 3, 0)]).verdict).toBe("agree");
  });

  it("no surfaces is empty, not agreement", () => {
    expect(judgeSurfaces([]).verdict).toBe("empty");
  });
});
