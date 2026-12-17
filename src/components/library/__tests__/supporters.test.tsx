import { describe, it, expect, afterEach } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { Supporters, SupportersCard } from "@/components/library/Supporters";
import { PAYPAL_URL, PERKS, SUPPORTERS, TIERS, USERNAMES, VENMO_URL, groupByTier, lines, tierLine, tierOf, topHeld, totalOf } from "@/lib/support/supporters";

/** The thank-you board on /stats/supporters (2026-10-09; the show's lines and their own tab 2026-12-05). */

let root: Root | null = null;
let host: HTMLDivElement | null = null;

function render(node: React.ReactNode): HTMLDivElement {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(node));
  return host;
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

const board = (c: HTMLElement) =>
  [...c.querySelectorAll('[data-testid="supporter-lines"] > li')].map((li) => ({
    tier: li.getAttribute("data-tier"),
    heading: li.querySelector("h3")?.textContent,
    open: li.hasAttribute("data-open"),
    people: [...li.querySelectorAll("ul li")].map((x) => x.textContent),
  }));
const link = (c: HTMLElement) => c.querySelector('[data-testid="donate-links"] a')!;
const links = (c: HTMLElement) => [...c.querySelectorAll('[data-testid="donate-links"] a')];
/** Today's list without its Area 51 Callers: the board as it was while that line was open. */
const OPEN_51 = SUPPORTERS.filter((s) => tierOf(s).id !== "area51");
const lamp = (c: HTMLElement, tier: string) => c.querySelector(`[data-tier="${tier}"] [data-testid="tier-lamp"]`)!.className;

describe("the lines", () => {
  it("every line, highest first, with today's callers by name, newest first inside a line", () => {
    expect(board(render(<Supporters />))).toEqual([
      { tier: "area51", heading: "Area 51 Caller", open: false, people: ["Nibiki"] },
      { tier: "mels-hole", heading: "Mel's Hole", open: false, people: ["Joseph K."] },
      { tier: "wild-card", heading: "Wild Card Line", open: false, people: ["Alexandra M.", "Rachel B."] },
      { tier: "first-time", heading: "First-Time Caller", open: false, people: ["Cheryl O.", "Austin M.", "Craig A."] },
    ]);
  });

  it("a tier comes from the sum of a person's gifts, at each floor exactly", () => {
    const at = (gifts: number[]) => tierOf({ name: "A B.", gifts }).id;
    expect(at([100])).toBe("area51");
    expect(at([50, 50])).toBe("area51");
    expect(at([99])).toBe("mels-hole");
    expect(at([50])).toBe("mels-hole");
    expect(at([25, 25])).toBe("mels-hole");
    expect(at([49])).toBe("wild-card");
    expect(at([5, 5])).toBe("wild-card");
    expect(at([9])).toBe("first-time");
    expect(at([1])).toBe("first-time");
    expect(totalOf({ name: "A B.", gifts: [5, 10, 20] })).toBe(35);
    expect(TIERS.map((t) => [t.id, t.name, t.min])).toEqual([
      ["area51", "Area 51 Caller", 100],
      ["mels-hole", "Mel's Hole", 50],
      ["wild-card", "Wild Card Line", 10],
      ["first-time", "First-Time Caller", 0],
    ]);
  });

  it("names, never amounts: the board shows who is on a line, not what they gave", () => {
    const text = render(<Supporters supporters={[{ name: "Cal D.", gifts: [37] }]} />).textContent!;
    expect(text).toContain("Cal D.");
    expect(text).not.toContain("$37");
    // The floors are shown, once per line.
    expect(text).toContain("$100 or more");
    expect(text).toContain("Any amount");
  });

  it("a second gift moves a person up a line", () => {
    const c = render(<Supporters supporters={[{ name: "Ann B.", gifts: [5] }, { name: "Cal D.", gifts: [40, 60] }]} />);
    expect(board(c).filter((l) => !l.open)).toEqual([
      { tier: "area51", heading: "Area 51 Caller", open: false, people: ["Cal D."] },
      { tier: "first-time", heading: "First-Time Caller", open: false, people: ["Ann B."] },
    ]);
  });

  it("grouping keeps every person once; lines() keeps empty lines, groupByTier leaves them out", () => {
    expect(lines(SUPPORTERS).flatMap((x) => x.supporters).length).toBe(SUPPORTERS.length);
    expect(lines([]).map((x) => x.tier.id)).toEqual(TIERS.map((t) => t.id));
    expect(groupByTier([{ name: "Ann B.", gifts: [15] }]).map((x) => x.tier.id)).toEqual(["wild-card"]);
    expect(topHeld(SUPPORTERS)?.tier.id).toBe("area51");
    expect(topHeld([])).toBeNull();
    expect(tierLine()).toBe("Area 51 Caller, $100 or more. Mel's Hole, $50 or more. Wild Card Line, $10 or more. First-Time Caller, any amount.");
  });
});

describe("the Area 51 line", () => {
  it("while nobody holds it, it is open: its lamp blinks and it asks for the first caller", () => {
    const c = render(<Supporters supporters={OPEN_51} />);
    expect(c.querySelector('[data-tier="area51"] [data-testid="area51-open"]')!.textContent).toBe(
      "The Area 51 line is open. Be the first caller.",
    );
    expect(lamp(c, "area51")).toContain("hd-callboard-lamp-open");
    // A held line is lit, steady; an open lower line is dark and still.
    expect(lamp(c, "mels-hole")).toContain("hd-callboard-lamp-lit");
    expect(lamp(c, "mels-hole")).not.toContain("hd-callboard-lamp-open");
    const empty = render(<Supporters supporters={[]} />);
    expect(lamp(empty, "wild-card")).not.toMatch(/lamp-(open|lit)/);
  });

  it("once someone holds it, it is lit and says nothing of being open", () => {
    const c = render(<Supporters supporters={[{ name: "Cal D.", gifts: [100] }]} />);
    expect(c.querySelector('[data-testid="area51-open"]')).toBeNull();
    expect(lamp(c, "area51")).toContain("hd-callboard-lamp-lit");
    expect(lamp(c, "area51")).not.toContain("hd-callboard-lamp-open");
  });

  it("the blink is slow and stops under prefers-reduced-motion", () => {
    const css = readFileSync(path.resolve("src/styles/stats.css"), "utf8");
    const rule = css.match(/\.hd-callboard-lamp-open\s*\{[^}]*\}/)![0];
    const secs = Number(rule.match(/animation:\s*hd-callboard-open\s+([\d.]+)s/)![1]);
    expect(secs).toBeGreaterThanOrEqual(2);
    expect(css).toMatch(/prefers-reduced-motion: reduce\)\s*\{\s*\.hd-callboard-lamp-open\s*\{\s*animation: none;/);
  });

  it("each line's perks show under it, only where there are some", () => {
    const c = render(<Supporters />);
    for (const t of TIERS) {
      const p = c.querySelector(`[data-tier="${t.id}"] [data-testid="tier-perk"]`);
      expect(p?.textContent ?? null, t.id).toBe(PERKS[t.id] ?? null);
    }
    expect(PERKS.area51).toBeTruthy();
  });
});

describe("the desktop card", () => {
  it("today's card names the Area 51 line and its caller (Nibiki, 2026-12-17)", () => {
    const c = render(<SupportersCard />);
    expect(c.querySelector('[data-testid="area51-open"]')).toBeNull();
    expect(c.querySelector("[data-tier]")!.getAttribute("data-tier")).toBe("area51");
    expect(c.textContent).toContain("Nibiki");
  });

  it("shows the open Area 51 line, the highest line held, and links to the board", () => {
    const c = render(<SupportersCard supporters={OPEN_51} />);
    expect(c.querySelector('[data-testid="area51-open"]')!.textContent).toBe("The Area 51 line is open.");
    expect(c.querySelector("[data-tier]")!.getAttribute("data-tier")).toBe("mels-hole");
    expect(c.textContent).toContain("Joseph K.");
    expect(c.textContent).not.toContain("Rachel B.");
    expect(c.querySelector('[data-testid="supporters-see-all"]')!.getAttribute("href")).toBe("/stats/supporters");
  });

  it("with Area 51 held, it names that line and no longer says it is open", () => {
    const c = render(<SupportersCard supporters={[{ name: "Cal D.", gifts: [120] }, { name: "Ann B.", gifts: [60] }]} />);
    expect(c.querySelector('[data-testid="area51-open"]')).toBeNull();
    expect(c.querySelector("[data-tier]")!.getAttribute("data-tier")).toBe("area51");
    expect(c.textContent).not.toContain("Ann B.");
  });

  it("See all supporters selects the tab in place when it can", () => {
    let seen = 0;
    const c = render(<SupportersCard onSeeAll={() => seen++} />);
    act(() => c.querySelector<HTMLAnchorElement>('[data-testid="supporters-see-all"]')!.click());
    expect(seen).toBe(1);
  });
});

describe("Supporters", () => {
  it("every name is a first name and an initial, never a full name", () => {
    for (const s of SUPPORTERS) {
      if (USERNAMES.has(s.name)) continue;
      expect(s.name, s.name).toMatch(/^[A-Z][a-z'-]+ [A-Z]\.$/);
    }
  });

  it("a username is one word, as given, and is on the list", () => {
    expect([...USERNAMES]).toEqual(["Nibiki"]);
    for (const u of USERNAMES) {
      expect(u).toMatch(/^[A-Za-z0-9_]{2,24}$/);
      expect(SUPPORTERS.some((s) => s.name === u), u).toBe(true);
    }
  });

  it("no full surname is anywhere in src/", () => {
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const n of readdirSync(dir)) {
        const p = path.join(dir, n);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(n) && !p.includes("__tests__") && /\b(Bess|Anstett)\b/.test(readFileSync(p, "utf8"))) hits.push(p);
      }
    };
    walk("src");
    expect(hits).toEqual([]);
  });

  it("links to the Venmo, in a new tab", () => {
    const a = link(render(<Supporters />));
    expect(a.textContent).toBe("Chip in on Venmo: @sanger");
    expect(a.getAttribute("href")).toBe(VENMO_URL);
    expect(VENMO_URL).toBe("https://venmo.com/u/sanger");
    expect(a.getAttribute("target")).toBe("_blank");
    expect(a.getAttribute("rel")).toContain("noopener");
  });

  it("offers PayPal beside Venmo, for listeners outside the US, in a new tab", () => {
    const [venmo, paypal] = links(render(<Supporters />));
    expect(venmo.getAttribute("href")).toBe(VENMO_URL);
    expect(paypal.textContent).toBe("PayPal: paypal.me/JacksonSanger");
    expect(paypal.getAttribute("href")).toBe(PAYPAL_URL);
    expect(PAYPAL_URL).toBe("https://www.paypal.me/JacksonSanger");
    expect(paypal.getAttribute("target")).toBe("_blank");
    expect(paypal.getAttribute("rel")).toContain("noopener");
  });

  it("no em dash in its copy", () => {
    expect(render(<Supporters />).textContent).not.toContain("—");
    expect(render(<SupportersCard />).textContent).not.toContain("—");
    for (const p of Object.values(PERKS)) expect(p).not.toContain("—");
  });

  it("with nobody yet, every line is open and the links are there", () => {
    const c = render(<Supporters supporters={[]} />);
    expect(board(c).every((l) => l.open)).toBe(true);
    expect(links(c).map((a) => a.getAttribute("href"))).toEqual([VENMO_URL, PAYPAL_URL]);
  });
});
