import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/**
 * One listener number, one name (views plan item 6; the lead for Jackson,
 * 2026-12-17 and 2026-12-22): every surface shows one count, everyone playing
 * any show, as "N listening now" (listeningNow in now-feed.ts). The station's
 * own "N listening live", the "online" counts and the old "tuned in" ones are
 * gone: one visit read 3, 5 and 15 on three screens.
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

  it("no component prints a count as 'listening live' or 'N online'", () => {
    // The traffic chart is history (peaks and averages per hour), not a count of now.
    const hits = sources("src/components")
      .filter((p) => !p.endsWith("TrafficChart.tsx"))
      .filter((p) => /\}(<\/span>)? (listening live|online)\b/.test(readFileSync(p, "utf8")));
    expect(hits).toEqual([]);
  });

  it("control: the Live screen's count is listeningNow, the one wording", () => {
    const station = readFileSync("src/components/live/LiveStation.tsx", "utf8");
    expect(station).toContain("{listeningNow(presence)}");
    const feed = readFileSync("src/services/stats/now-feed.ts", "utf8");
    expect(feed).toContain("listening now`");
  });
});
