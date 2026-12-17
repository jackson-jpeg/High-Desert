import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/**
 * One listener number, one name (views plan item 6; the lead for Jackson,
 * 2026-12-17): "listening" is the word for people playing audio, and the
 * station's own count is "N listening live". The old "tuned in now" and
 * "tuned in live" counts are gone from every surface.
 */
function sources(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) {
      if (n !== "__tests__") sources(p, out);
    } else if (n.endsWith(".tsx")) out.push(p);
  }
  return out;
}

describe("the listener count's wording", () => {
  it("no component prints a count as 'tuned in now' or 'tuned in live'", () => {
    const hits = sources("src/components").filter((p) => /\}(<\/span>)? tuned in (now|live)/.test(readFileSync(p, "utf8")));
    expect(hits).toEqual([]);
  });

  it("control: the station's count is 'listening live' where it is drawn", () => {
    const station = readFileSync("src/components/live/LiveStation.tsx", "utf8");
    expect(station).toContain("presence.live} listening live");
  });
});
