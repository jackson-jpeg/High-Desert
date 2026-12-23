import { mkdirSync } from "node:fs";
import { test, expect, type Page } from "./fixtures";

/**
 * The station on a phone with a weak mobile signal (feedback, 2026-12-12:
 * "Doesnt seem to play nice on mobile networks, sounds like a skipping cd").
 *
 * Every stall used to end with a seek to the live second, which the element
 * had not downloaded, so each catch-up was the next stall: a second of sound,
 * a cut, a jump ahead. Now a catch-up to an undownloaded second is made at
 * most once in five minutes (COLD_SEEK_GAP_MS, src/audio/live-controller.ts)
 * and the station plays behind in between.
 *
 * The audio is the e2e stack's silent fixture with its weak mode on (the
 * cookie `hd_e2e_weak=1`, scripts/e2e-mirror.mjs), reached by the player's
 * failover from a refused archive.org: each request's first 8 s at once, then bursts of 4 s of audio every 7 s
 * shared by every request for the file, so the element
 * really runs dry, in the real browser. The spec counts the element's own
 * `waiting` (the link was weak: the control) and `seeking` events after the
 * show first plays. Run it through scripts/live-e2e-stack.mjs (the header of
 * e2e/live.spec.ts has the commands); `iphone` (E2E_WEBKIT=1) and `mobile`.
 * Screenshots of the Live screen while it plays behind go to
 * test-results/weak-link/ (evidence, not baselines).
 */

const OUT = process.env.WEAK_LINK_OUT ?? "test-results/weak-link";
mkdirSync(OUT, { recursive: true });
/** How long the station plays on the weak link. */
const LISTEN_MS = 120_000;
/** The station's drift check (src/audio/live-controller.ts, DRIFT_CHECK_MS). */
const DRIFT_CHECK_MS = 10_000;

const CASES = [
  { look: "win98", scheme: "light", width: 375, height: 667 },
  { look: "win98", scheme: "light", width: 390, height: 844 },
  { look: "win98", scheme: "light", width: 430, height: 932 },
  { look: "win98", scheme: "dark", width: 390, height: 844 },
  { look: "night", scheme: "light", width: 375, height: 667 },
  { look: "night", scheme: "light", width: 390, height: 844 },
  { look: "night", scheme: "light", width: 430, height: 932 },
  { look: "night", scheme: "dark", width: 390, height: 844 },
] as const;

/** Find the player's element (detached, never in the DOM) and count its events from its first `playing`. */
async function installProbe(page: Page) {
  await page.addInitScript(() => {
    type Probe = { el: HTMLMediaElement | null; played: boolean; waits: number; seeks: number; warm: number; firstAt: number; heard: number; lastT: number; src: string; settling: boolean };
    const w = window as unknown as { __hdProbe: Probe };
    w.__hdProbe = { el: null, played: false, waits: 0, seeks: 0, warm: 0, firstAt: 0, heard: 0, lastT: 0, src: "", settling: false };
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      const p = w.__hdProbe;
      if (this.src && /\/mirror\/|archive\.org/.test(this.src) && p.el !== this) {
        p.el = this;
        this.addEventListener("playing", () => {
          if (!p.played) p.firstAt = this.currentTime;
          p.played = true;
          p.settling = false;
        });
        // Seconds heard, summed across shows: the slot can end inside the two
        // minutes, and the next show starts from 0 (its tune-in jump is not a
        // skip; it is counted from its own first playing).
        this.addEventListener("timeupdate", () => {
          const t = this.currentTime;
          if (this.src !== p.src) {
            if (p.src) p.settling = true;
            p.src = this.src;
          } else if (p.played && !this.paused && t > p.lastT && t - p.lastT < 2) {
            p.heard += t - p.lastT;
          }
          p.lastT = t;
        });
        this.addEventListener("waiting", () => {
          if (p.played) p.waits += 1;
        });
        // A jump into what the element already holds costs no download and
        // stays allowed ("warm"); one to a second it does not hold is the skip.
        this.addEventListener("seeking", () => {
          if (!p.played || p.settling || this.src !== p.src) return;
          const t = this.currentTime;
          const r = this.buffered;
          let held = false;
          for (let i = 0; i < r.length; i++) if (t >= r.start(i) && t + 1 <= r.end(i)) held = true;
          if (held) p.warm += 1;
          else p.seeks += 1;
        });
      }
      return play.call(this);
    };
    try {
      localStorage.setItem("hd-not-counted", "1");
      localStorage.setItem("hd-milestones-seen", "[2,10,100]");
      localStorage.setItem("hd-swipe-tip-seen", "1");
    } catch {
      /* storage blocked */
    }
  });
}

function probe(page: Page) {
  return page.evaluate(() => {
    type Probe = { el: HTMLMediaElement | null; played: boolean; waits: number; seeks: number; warm: number; firstAt: number; heard: number; lastT: number; src: string; settling: boolean };
    const p = (window as unknown as { __hdProbe: Probe }).__hdProbe;
    return { played: p.played, waits: p.waits, seeks: p.seeks, warm: p.warm, heard: p.heard, paused: p.el?.paused ?? true };
  });
}

for (const c of CASES) {
  test.describe(`weak link, ${c.look} ${c.scheme} ${c.width}`, () => {
    test.use({ colorScheme: c.scheme });
    // GStreamer (Playwright's WebKit on Linux) sometimes never starts on this
    // stream at all, before any station logic runs: one more try there.
    test.describe.configure({ retries: process.env.E2E_WEBKIT ? 1 : 0 });

    test("the station plays behind instead of skipping ahead after every stall", async ({ page, baseURL, browserName }, info) => {
      test.skip(!info.project.use.isMobile, "a phone");
      // Chromium only (the lead, 2026-12-23). Playwright's Linux WebKit (GStreamer)
      // never plays this throttled stream, with or without the fix: main's own
      // player heard 10, 0, 0 and 0 s in four runs, the fix 0 s in four, while
      // the page said it was playing (2 timeupdates in 2.5 min). It tests Linux,
      // not the station. A real iPhone is checked by hand instead.
      test.skip(browserName === "webkit", "Linux WebKit never plays the throttled stream, even on main: checked by hand on an iPhone");
      test.setTimeout(LISTEN_MS + 120_000);
      await page.setViewportSize({ width: c.width, height: c.height });
      const host = new URL(baseURL!).hostname;
      await page.context().addCookies([{ name: "hd_look", value: c.look, domain: host, path: "/", sameSite: "Lax" }]);
      await installProbe(page);
      // The weak link is a cookie the e2e stack reads on /mirror
      // (scripts/e2e-mirror.mjs), so the element's own request goes untouched,
      // Range and all. archive.org's audio is refused and the player's own
      // failover takes the station to /mirror, a same-origin request that
      // carries the cookie, in both browsers alike. (A redirect would not do:
      // WebKit cannot answer with one in Playwright, and after a cross-origin
      // redirect the cookie is not sent.) The drift logic is the same on any source.
      await page.context().addCookies([{ name: "hd_e2e_weak", value: "1", domain: host, path: "/", sameSite: "Lax" }]);
      const served: string[] = [];
      page.on("request", (req) => {
        if (/\/mirror\/archive(:|%3A)/i.test(new URL(req.url()).pathname)) served.push(req.url());
      });
      await page.route(/^https:\/\/([a-z0-9-]+\.)*archive\.org\/download\//, (route) => route.abort("failed"));

      await page.goto("/live");
      await expect(page.getByTestId("live-hero")).toBeVisible({ timeout: 45_000 });
      await expect(page.locator("#app-loading")).toBeHidden({ timeout: 15_000 });
      await page.getByTestId("live-tune-in").click();
      await expect.poll(async () => (await probe(page)).played, { timeout: 60_000 }).toBe(true);

      await page.waitForTimeout(LISTEN_MS);
      const p = await probe(page);
      const name = `${info.project.name}-${c.look}-${c.scheme}-${c.width}`;
      await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: false });
      console.log(`[weak-link] ${name}: ${p.waits} stalls, ${p.seeks} cold seeks, ${p.warm} warm, ${Math.round(p.heard)} s heard`);

      expect(served.length, "the show came from the stack's weak fixture").toBeGreaterThan(0);
      // The control: the link really was weak (the element ran dry, again and again).
      // (Chromium waits out a stall until several bursts are in: few, long ones.)
      // Playwright's WebKit on Linux plays through GStreamer, not iOS's media
      // stack: it fires no `waiting` here and reads on from where it started, so
      // there this control is skipped. It still tells the two builds apart: the
      // build before the fix made 13 jumps in the two minutes, one per drift check.
      if (browserName !== "webkit") expect(p.waits, "stalls on the weak link").toBeGreaterThanOrEqual(2);
      // At most one catch-up to an undownloaded second in the two minutes;
      // before the fix it was one per stall.
      // WebKit on Linux freezes its playhead after each jump on this stream and
      // only a jump starts it again (the stuck-playhead catch-up, every two
      // still checks): there, at most one per two checks, where the build
      // before the fix made one per check (13 in the two minutes).
      const most = browserName === "webkit" ? Math.floor(LISTEN_MS / (2 * DRIFT_CHECK_MS)) : 1;
      expect(p.seeks, `jumps to undownloaded audio after ${p.waits} stalls`).toBeLessThanOrEqual(most);
      // It kept playing: no error, still unpaused, and the show moved on.
      expect(p.paused).toBe(false);
      expect(p.heard, "seconds heard").toBeGreaterThan(15);
      await expect(page.getByRole("alertdialog")).toHaveCount(0);
      // Nor its red banner over a show that is playing (the start the watchdog
      // gave up on, then played: "isn't coming through" stayed up, 2026-12-23).
      await expect(page.getByTestId("player-error-banner")).toHaveCount(0);
    });
  });
}
