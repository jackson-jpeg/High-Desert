import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { createServer as createTlsServer } from "node:https";
import { createServer, type Server, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { DESKTOP_QUERY } from "../src/hooks/useMediaQuery";
import { test, expect, type Page } from "./fixtures";
import { auditLayout, type LayoutProblem } from "./phone-layout";
import { serveFixture } from "./tone-fixture";
import { communityKey } from "../src/lib/utils/community-key";

/**
 * The phone walk (the lead for Jackson, 2026-12-22: "walk EVERY page, menu,
 * sheet, player state, chat state and settings ... at 375/390/430, light and
 * dark"). Where e2e/phone-layout.spec.ts holds the routes and the More sheet
 * to the rules, this walks everything a listener can reach on a phone, in
 * both looks, with the system set to light and to dark, and writes a
 * screenshot of each state for a person to look at.
 *
 * It may be pointed at production, so the browser it drives is never a
 * listener and never a caller:
 *  - every write to the site (any method but GET and HEAD) is answered in the
 *    page with {ok: true} and never leaves it (`writes` lists them);
 *  - every /live-api request is answered in the page: the phone lines' stream
 *    comes from a stub server this spec runs (a hello with fourteen calls),
 *    `me` and the Request Line from fixtures. Nothing reaches the chat
 *    service, so no caller is minted and nothing is posted;
 *  - the audio is a local tone (e2e/tone-fixture.ts), never archive.org;
 *  - GET answers under /api/ are kept for the run and replayed, so a walk of
 *    a hundred screens reads each once and never meets a rate limit;
 *  - `hd-not-counted` is set, and the fixture blocks the service worker.
 *
 * PHONE_WALK=<dir> writes <look>-<scheme>-<w>-<NN-state>.png there, and
 * problems.json: every state's audit (e2e/phone-layout.ts) plus the layout
 * shift the state caused ("jump", from the browser's layout-shift entries).
 * The walk itself does not fail on a problem: it is a survey. A state that
 * could not be reached is listed under "missed".
 */

const LOOKS = ["win98", "night"] as const;
type Look = (typeof LOOKS)[number];
const SCHEMES = ["light", "dark"] as const;
const SIZES = [
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
] as const;
const ONLY_WIDTH = process.env.PHONE_WALK_WIDTH ? Number(process.env.PHONE_WALK_WIDTH) : null;
const ONLY_LOOK = process.env.PHONE_WALK_LOOK ?? null;
const ONLY_SCHEME = process.env.PHONE_WALK_SCHEME ?? null;
const OUT = process.env.PHONE_WALK ?? "test-results/phone-walk";
mkdirSync(OUT, { recursive: true });

const SHOW = "/show/1992-12-12-area-51-john-lear-bob-lazar";
const SHOW_COMMUNITY_KEY = communityKey({
  archiveIdentifier: "ultimate-ultimate-art-bell-collection",
  fileName: "1992-12-12 - Coast to Coast AM with Art Bell - Area 51 - John Lear - Bob Lazar.mp3",
})!;
const SHOW_KEY = "archive:ultimate-ultimate-art-bell-collection:1992-12-12 - Coast to Coast AM with Art Bell - Area 51 - John Lear - Bob Lazar.mp3";

// ---------------------------------------------------------------------------
// The phone lines, answered in the page.

const ago = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
const YOU = { name: "Night Owl", line: "Line 3", place: "Asuncion", firstCall: false, admin: false, badge: null };
const LONG =
  "Art, I have been driving the 95 north of Beatty for three hours and every station on the dial goes to static at exactly the same mile marker, then comes back with a voice reading numbers.";
const CALLS = [
  [40, "Desert Rat", "Rachel", "Area 51 Line", "The lights over the ridge are back. Third night running."],
  [38, "Long-Haul Trucker", null, "West of the Rockies", LONG],
  [35, "Sleepless Prospector", "Tonopah", "Wildcard Line", "Did Art ever find out who the Area 51 caller was?"],
  [26, "Night Owl", "Asuncion", "Line 3", "First time calling in. Hello from Paraguay!"],
  [22, "Skywatcher", "Sedona", "East of the Rockies", "Clear skies here. Nothing moving tonight."],
  [15, "Cab Driver", "Las Vegas", "Line 6", "Picked up a fare who asked for Rachel at 2 AM. Tipped in silver dollars."],
  [9, "Time Traveler", null, "Area 51 Line", "I've heard this show before. It ends well."],
  [3, "Truck Stop Waitress", "Baker", "Line 1", "Coffee's on for anyone driving the 15 tonight."],
] as const;
const HELLO = () => ({
  you: YOU,
  slowMode: { on: false, until: null, intervalMs: 3000, forced: false },
  recent: CALLS.map(([m, name, place, line, body], i) => ({ id: i + 1, at: ago(m), name, place, line, body, badge: i === 0 ? "area51" : null })),
  resumed: false,
  hidden: [],
  tuneins: [
    { at: ago(21.5), count: 1, places: [] },
    { at: ago(21), count: 1, places: [] },
    { at: ago(20.5), count: 1, places: ["Ohio"] },
  ],
  archive: [
    {
      id: "walk-moment",
      at: ago(16),
      text: "On 11 September 1997 a caller to the Area 51 line broke down on the air, and the satellite feed dropped moments later.",
      form: "moment",
      speaker: null,
      episode: { airDate: "1997-09-11", title: "Area 51 Caller" },
      reason: "archive",
      source: { title: "Coast to Coast AM", url: "https://en.wikipedia.org/wiki/Art_Bell", supports: "the call" },
    },
  ],
});
const ME = { ...YOU, mutedUntil: null, nextNameChangeInS: 0, nextPlaceChangeInS: 0, slowMode: { on: false } };

let servers: Server[] = [];
const ports: Record<string, number> = {};
const streams = new Set<ServerResponse>();

// The stub speaks https (a throwaway certificate, ignoreHTTPSErrors): a
// request intercepted on an https page may only be sent on over https.
test.use({ ignoreHTTPSErrors: true, navigationTimeout: 30_000, actionTimeout: 8_000 });

test.beforeAll(async () => {
  const dir = mkdtempSync(`${tmpdir()}/hd-walk-`);
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", `${dir}/k.pem`, "-out", `${dir}/c.pem`, "-days", "1", "-subj", "/CN=127.0.0.1"], { stdio: "ignore" });
  const tls = { key: readFileSync(`${dir}/k.pem`), cert: readFileSync(`${dir}/c.pem`) };
  rmSync(dir, { recursive: true, force: true });
  const handler = (req: IncomingMessage, res: ServerResponse) => {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" });
    res.write("retry: 600000\n\n");
    res.write(`id: 8\nevent: hello\ndata: ${JSON.stringify(HELLO())}\n\n`);
    streams.add(res);
    req.on("close", () => streams.delete(res));
  };
  servers = [createServer(handler), createTlsServer(tls, handler) as unknown as Server];
  for (const [i, proto] of (["http:", "https:"] as const).entries()) {
    await new Promise<void>((resolve) => servers[i].listen(0, "127.0.0.1", resolve));
    ports[proto] = (servers[i].address() as AddressInfo).port;
  }
});

test.afterAll(async () => {
  for (const res of streams) res.end();
  await Promise.all(servers.map((x) => new Promise<void>((resolve) => x.close(() => resolve()))));
});

// ---------------------------------------------------------------------------
// The browser that is nobody.

const apiCache = new Map<string, { status: number; headers: Record<string, string>; body: Buffer }>();

async function isolate(page: Page, baseURL: string, writes: string[], requests: unknown): Promise<void> {
  const origin = new URL(baseURL).origin;
  // Registered first, so it is consulted last: anything the routes below pass on.
  await page.route(
    (url) => url.origin === origin,
    async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (req.method() !== "GET" && req.method() !== "HEAD") {
        writes.push(`${req.method()} ${url.pathname}`);
        return route.fulfill({ json: { ok: true } });
      }
      if (url.pathname.startsWith("/api/") && !url.pathname.startsWith("/api/live/time")) {
        const key = url.pathname + url.search;
        let hit = apiCache.get(key);
        if (!hit) {
          const res = await route.fetch().catch(() => null);
          if (!res) return route.abort();
          hit = { status: res.status(), headers: res.headers(), body: await res.body() };
          if (res.ok()) apiCache.set(key, hit);
        }
        return route.fulfill({ status: hit.status, headers: hit.headers, body: hit.body });
      }
      return route.fallback();
    },
  );
  await page.route("**/live-api/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (req.method() !== "GET") {
      writes.push(`${req.method()} ${path}`);
      return route.fulfill({ json: { ok: true } });
    }
    if (path.endsWith("/stream")) return route.continue({ url: `${new URL(baseURL).protocol}//127.0.0.1:${ports[new URL(baseURL).protocol]}/stream` });
    if (path.endsWith("/me")) return route.fulfill({ json: ME });
    if (path.endsWith("/requests")) return route.fulfill({ json: requests });
    return route.fulfill({ status: 404, json: { error: "walk" } });
  });
  // The audio: a local tone for archive.org and the mirror alike.
  await page.route(/archive\.org\/(download|\d|serve)|\/mirror\/(?!manifest|magnet)/, (route) => serveFixture(route, true));
  await page.route(/^https:\/\/[^/]*archive\.org\//, (route) =>
    /\.mp3|download/.test(route.request().url()) ? serveFixture(route, true) : route.fallback(),
  );
}

function requestsFixture() {
  const now = Date.now();
  const nom = (id: number, fileHash: string, title: string, airDate: string, guestName: string, votes: number, name: string, place: string | null, note: string | null) => ({
    id,
    fileHash,
    title,
    airDate,
    guestName,
    name,
    place,
    note,
    votes,
    mine: false,
    voted: false,
  });
  return {
    day: new Date(now).toISOString().slice(0, 10),
    closesAt: now + 5 * 3600_000,
    startsAt: now + 7 * 3600_000,
    nominations: [
      nom(1, SHOW_KEY, "Area 51 with John Lear and Bob Lazar", "1992-12-12", "John Lear, Bob Lazar", 7, "Desert Rat", "Rachel", "The one that started it all for me."),
      nom(
        2,
        "archive:ultimate-ultimate-art-bell-collection:1995-12-10 - Dreamland with Art Bell - Linda Moulton Howe - Ingo Swann - NASA Scientist & Energy - Dr. Brian O' Leary.mp3",
        "Dreamland - Linda Moulton Howe with Ingo Swann, Dr. Brian O'Leary on Energy",
        "1995-12-10",
        "Linda Moulton Howe",
        3,
        "Long-Haul Trucker",
        null,
        null,
      ),
    ],
    nominated: false,
    tonight: null,
    admin: false,
  };
}

// ---------------------------------------------------------------------------
// One state: a screenshot, the audit, the jump.

interface StateResult {
  state: string;
  shot: string;
  problems: LayoutProblem[];
  jump: number;
}

async function settle(page: Page): Promise<void> {
  await expect(page.locator("#app-loading")).toBeHidden({ timeout: 30_000 }).catch(() => undefined);
  await page
    .locator('[role="listbox"][aria-label="Episodes"] [role="option"]')
    .first()
    .waitFor({ state: "visible", timeout: 6_000 })
    .catch(() => undefined);
  await page.waitForTimeout(900);
}

async function quiet(page: Page): Promise<void> {
  await page
    .evaluate(() =>
      Promise.race([
        Promise.all(
          document
            .getAnimations()
            .filter((a) => a.playState === "running" && Number.isFinite(a.effect?.getTiming().iterations ?? Infinity))
            .map((a) => a.finished.catch(() => undefined)),
        ),
        new Promise((r) => setTimeout(r, 2_500)),
      ]),
    )
    .catch(() => undefined);
}

/** Start counting layout shifts from now (what the next action moves). */
async function markJump(page: Page): Promise<void> {
  await page
    .evaluate(() => {
      const w = window as unknown as { __hdShift?: number; __hdObs?: PerformanceObserver };
      w.__hdShift = 0;
      if (!w.__hdObs) {
        w.__hdObs = new PerformanceObserver((list) => {
          for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) {
            if (!e.hadRecentInput) w.__hdShift = (w.__hdShift ?? 0) + e.value;
          }
        });
        w.__hdObs.observe({ type: "layout-shift", buffered: false });
      }
    })
    .catch(() => undefined);
}

class Walk {
  results: StateResult[] = [];
  missed: string[] = [];
  n = 0;
  constructor(
    private page: Page,
    private prefix: string,
  ) {}

  async shot(state: string, scope?: string): Promise<void> {
    const page = this.page;
    await quiet(page);
    const file = `${this.prefix}-${String(++this.n).padStart(2, "0")}-${state}.png`;
    await page.screenshot({ path: `${OUT}/${file}` });
    const phone = await page.evaluate((q) => !matchMedia(q).matches, DESKTOP_QUERY);
    const problems = await page.evaluate(auditLayout, { phone, scope }).catch(() => [] as LayoutProblem[]);
    const jump = await page.evaluate(() => (window as unknown as { __hdShift?: number }).__hdShift ?? 0).catch(() => 0);
    this.results.push({ state, shot: file, problems, jump: Math.round(jump * 1000) / 1000 });
  }

  /** Run one step; a step that cannot be reached is recorded, never fatal. */
  async step(state: string, fn: () => Promise<void>): Promise<void> {
    console.log(`  step ${this.prefix} ${state}`);
    try {
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        fn(),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("step took over 90 s")), 90_000);
        }),
      ]).finally(() => clearTimeout(timer));
    } catch (e) {
      this.missed.push(`${state}: ${String((e as Error).message).split("\n")[0].slice(0, 160)}`);
      await this.page.screenshot({ path: `${OUT}/${this.prefix}-MISSED-${state}.png` }).catch(() => undefined);
      await this.page.keyboard.press("Escape").catch(() => undefined);
    }
  }
}

async function go(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await settle(page);
  await markJump(page);
}

async function openMore(page: Page) {
  await page.locator('[data-nav="more"]').click();
  const sheet = page.getByRole("dialog", { name: "Menu" });
  await expect(sheet).toBeVisible();
  return sheet;
}

for (const look of LOOKS) {
  if (ONLY_LOOK && look !== ONLY_LOOK) continue;
  for (const scheme of SCHEMES) {
    if (ONLY_SCHEME && scheme !== ONLY_SCHEME) continue;
    for (const size of SIZES) {
      if (ONLY_WIDTH && size.width !== ONLY_WIDTH) continue;
      test.describe(`${look} ${scheme} ${size.width}`, () => {
        test.use({ colorScheme: scheme });

        test("walk", async ({ page, baseURL, isMobile }) => {
          test.skip(!isMobile, "a phone");
          test.setTimeout(900_000);
          await page.setViewportSize(size);
          const writes: string[] = [];
          await isolate(page, baseURL!, writes, requestsFixture());
          const host = new URL(baseURL!).hostname;
          await page.context().addCookies([{ name: "hd_look", value: look, domain: host, path: "/", sameSite: "Lax" }]);
          await page.addInitScript(() => {
            try {
              localStorage.setItem("hd-not-counted", "1");
              localStorage.setItem("hd-milestones-seen", "[2,10,100]");
              localStorage.setItem("hd-swipe-tip-seen", "1");
            } catch {
              /* storage blocked */
            }
          });
          const w = new Walk(page, `${look}-${scheme}-${size.width}`);

          // Every route.
          const routes: [string, string][] = [
            ["/", "home"],
            ["/library", "library"],
            ["/library?view=dial", "dial"],
            ["/stats", "stats-station"],
            ["/stats/supporters", "stats-supporters"],
            [SHOW, "show"],
            ["/shows", "shows"],
            ["/shows/1997", "shows-1997"],
            ["/topics", "topics"],
            ["/tonight", "tonight"],
            ["/request-line", "request-line"],
            ["/privacy", "privacy"],
          ];
          for (const [path, state] of routes) {
            await w.step(state, async () => {
              await go(page, path);
              await w.shot(state);
              // The bottom of a long page: where footers and players collide.
              const tall = await page.evaluate(() => document.scrollingElement!.scrollHeight > innerHeight * 1.5);
              if (tall && !path.startsWith("/library")) {
                await page.evaluate(() => scrollTo(0, document.scrollingElement!.scrollHeight));
                await page.waitForTimeout(400);
                await w.shot(`${state}-end`);
              }
            });
          }
          for (const tab of ["You", "Archive"]) {
            await w.step(`stats-${tab.toLowerCase()}`, async () => {
              await go(page, "/stats");
              await page.getByRole("tab", { name: tab }).click();
              await page.waitForTimeout(900);
              await w.shot(`stats-${tab.toLowerCase()}`);
            });
          }
          await w.step("guest", async () => {
            await go(page, SHOW);
            const href = await page.locator('a[href^="/guest/"]').first().getAttribute("href");
            await go(page, href!);
            await w.shot("guest");
          });
          await w.step("topic", async () => {
            await go(page, "/topics");
            const href = await page.locator('a[href^="/topic/"]').first().getAttribute("href");
            await go(page, href!);
            await w.shot("topic");
          });

          // Live, and the phone lines.
          await w.step("live", async () => {
            await go(page, "/live");
            await w.shot("live");
            await page.evaluate(() => scrollTo(0, document.scrollingElement!.scrollHeight));
            await page.waitForTimeout(400);
            await w.shot("live-end");
          });
          await w.step("lines", async () => {
            await go(page, "/live?lines=1");
            await expect(page.getByTestId("live-chat-sheet")).toBeVisible();
            // The stub's calls; the sheet is shot either way.
            await page.getByTestId("live-message").first().waitFor({ timeout: 8_000 }).catch(() => undefined);
            await w.shot("lines", '[data-testid="live-chat-sheet"]');
          });
          await w.step("lines-typing", async () => {
            const box = page.getByTestId("live-chat-sheet").getByRole("textbox").first();
            await box.waitFor({ timeout: 8_000 });
            await box.fill("Hello from the high desert, first time caller, long time listener.");
            await w.shot("lines-typing", '[data-testid="live-chat-sheet"]');
            await box.fill("");
          });
          await w.step("lines-name", async () => {
            await page.getByTestId("live-chat-sheet").getByRole("button", { name: /change name/i }).first().click();
            await page.waitForTimeout(300);
            await w.shot("lines-name", '[data-testid="live-chat-sheet"]');
            await page.keyboard.press("Escape");
          });
          await w.step("live-tuned", async () => {
            await go(page, "/live");
            await markJump(page);
            await page.getByTestId("live-tune-in").first().click();
            await page.waitForTimeout(2_500);
            await w.shot("live-tuned");
          });
          await w.step("live-held", async () => {
            await page.getByRole("button", { name: /^Pause$/ }).filter({ visible: true }).first().click();
            await page.waitForTimeout(800);
            await w.shot("live-held");
          });

          // The player: a show from the Library, mini, expanded, paused.
          await w.step("detail", async () => {
            await go(page, `/library?show=${encodeURIComponent(SHOW_COMMUNITY_KEY)}`);
            await page.getByRole("button", { name: /^▶ Play$/ }).filter({ visible: true }).first().waitFor();
            await page.waitForTimeout(800);
            await w.shot("detail");
          });
          await w.step("playing-mini", async () => {
            await go(page, `/library?show=${encodeURIComponent(SHOW_COMMUNITY_KEY)}`);
            await markJump(page);
            await page.getByRole("button", { name: /^▶ Play$/ }).filter({ visible: true }).first().click();
            const close = page.getByRole("button", { name: "Close detail" }).filter({ visible: true }).first();
            if (await close.isVisible().catch(() => false)) await close.click();
            else await page.keyboard.press("Escape");
            await page.waitForTimeout(2_500);
            await w.shot("playing-mini");
          });
          await w.step("player-expanded", async () => {
            await markJump(page);
            await page.getByRole("button", { name: "Expand player" }).first().click();
            await page.waitForTimeout(900);
            await w.shot("player-expanded");
            await page.evaluate(() => {
              const el = document.querySelector('[data-testid="mobile-player-expanded"]');
              const sc = el && [el, ...el.querySelectorAll("*")].find((n) => n.scrollHeight > n.clientHeight + 4 && getComputedStyle(n).overflowY !== "visible");
              if (sc) sc.scrollTop = sc.scrollHeight;
            });
            await page.waitForTimeout(400);
            await w.shot("player-expanded-end");
          });
          await w.step("player-sleep", async () => {
            await page.getByRole("button", { name: /sleep/i }).first().click();
            await page.waitForTimeout(500);
            await w.shot("player-sleep");
            await page.keyboard.press("Escape");
          });
          await w.step("player-paused", async () => {
            await markJump(page);
            await page.getByRole("button", { name: /^pause/i }).first().click();
            await page.waitForTimeout(800);
            await w.shot("player-paused");
            await page.getByRole("button", { name: /collapse|close|minimi/i }).first().click().catch(() => undefined);
          });

          // The More sheet, its folds, and every dialog it opens.
          await w.step("more", async () => {
            await go(page, "/library");
            await openMore(page);
            await page.waitForTimeout(400);
            await w.shot("more", '[role="dialog"][aria-label="Menu"]');
            const sheet = page.getByRole("dialog", { name: "Menu" });
            await sheet.evaluate((el) => {
              const sc = [el, ...el.querySelectorAll("*")].find((n) => n.scrollHeight > n.clientHeight + 4);
              if (sc) sc.scrollTop = sc.scrollHeight;
            });
            await page.waitForTimeout(300);
            await w.shot("more-end", '[role="dialog"][aria-label="Menu"]');
            const folds = sheet.locator("[data-more-fold]");
            const n = await folds.count();
            for (let i = 0; i < n; i++) {
              const id = (await folds.nth(i).getAttribute("data-more-fold")) ?? String(i);
              await w.step(`more-${id}`, async () => {
                await folds.nth(i).click();
                const panel = page.locator(`[data-more-panel="${id}"]`);
                await expect(panel).toBeVisible();
                await w.shot(`more-${id}`, `[data-more-panel="${id}"]`);
                await panel.getByRole("button", { name: "Back" }).click();
              });
            }
          });
          const dialogs: [string, string][] = [
            ["more-display", "display"],
            ["more-sync", "sync"],
            ["more-feedback", "feedback"],
          ];
          for (const [id, state] of dialogs) {
            await w.step(state, async () => {
              await go(page, "/library");
              const sheet = await openMore(page);
              await sheet.getByTestId(id).click();
              await page.waitForTimeout(700);
              await w.shot(state, '[role="dialog"]:last-of-type');
            });
          }
          await w.step("about", async () => {
            await go(page, "/library");
            const sheet = await openMore(page);
            await sheet.getByRole("button", { name: /About High Desert/ }).click();
            await page.waitForTimeout(700);
            await w.shot("about", '[role="dialog"]:last-of-type');
          });

          // Extra large text, on the screens that carry the most words.
          await w.step("text-xl", async () => {
            await page.evaluate(() => localStorage.setItem("hd-text-scale", "1.3"));
            for (const [path, state] of [
              ["/live", "xl-live"],
              ["/library", "xl-library"],
              [SHOW, "xl-show"],
            ] as const) {
              await go(page, path);
              await w.shot(state);
            }
            await go(page, "/library");
            await openMore(page);
            await w.shot("xl-more", '[role="dialog"][aria-label="Menu"]');
            await page.evaluate(() => localStorage.setItem("hd-text-scale", "1"));
          });

          writeFileSync(`${OUT}/${look}-${scheme}-${size.width}.json`, JSON.stringify({ results: w.results, missed: w.missed, writes }, null, 2));
          // Nothing the walk did left the page.
          expect(writes.every((x) => !/stream|messages/.test(x) || x.startsWith("POST"))).toBe(true);
        });
      });
    }
  }
}
