import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The expanded phone player and the show sheet, checked at 390 x 844 with a
 * stubbed play() in both looks (2026-12-21).
 */
const read = (f: string) => readFileSync(join(process.cwd(), f), "utf8");

describe("the expanded phone player", () => {
  const player = read("src/components/player/AudioPlayer.tsx");

  it("draws the Level switch in the page's own look (Win98's was unstyled)", () => {
    expect(player).toContain('<ProcessingSwitches look={look} layout="rows" />');
    // Night's own desktop bar keeps its strip; the phone's rows follow the page.
    expect(player).not.toContain('<ProcessingSwitches look="night" layout="rows"');
  });

  it("gives the seek bar a 44 px tall target, not 12 px", () => {
    const at = player.indexOf("<SeekRange", player.indexOf("Mobile expanded overlay"));
    const seek = player.slice(at, player.indexOf("/>", at));
    expect(seek).toContain("h-[44px]");
    expect(seek).not.toContain("h-[12px]");
  });
});

describe("the show sheet", () => {
  it("keeps its links apart on a phone, so they never read as one sentence", () => {
    const actions = read("src/components/library/EpisodeActions.tsx");
    const row = actions.slice(actions.indexOf('data-testid="episode-manage"') - 200, actions.indexOf('data-testid="episode-manage"'));
    expect(row).toContain("gap-x-4");
    expect(row).not.toMatch(/gap-x-1\b/);
  });
});
