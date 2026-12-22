import { mkdirSync } from "node:fs";
import { test, expect, type Page } from "./fixtures";
import { serveFixture } from "./tone-fixture";
import { communityKey } from "../src/lib/utils/community-key";

/**
 * The phone's Now Playing sheet, the way Jackson met it on 2026-12-22 (iPhone,
 * Safari, 10:05 ET): on /live, tuned in, the player opened. Three faults:
 * the Live page showed through the sheet, Level's "Not on iPhone or iPad
 * yet" sat across it as a black bar, and the speed and sleep row was behind
 * the tab bar. The walk and the sleep-timer spec ran in Chromium only, where
 * none of it showed.
 *
 * Held here in both engines (the `iphone` project is WebKit with an iPhone
 * user agent, E2E_WEBKIT=1), both looks, at 375, 390 and 430:
 * - every point of the sheet hit-tests to the sheet, and its own background
 *   is opaque (alpha 1), so nothing of the page beneath can draw through;
 * - no element of the page beneath paints above it;
 * - the speed and sleep row clears the tab bar;
 * - on an iPhone, no Level (it cannot run there) and no scope (a dead line);
 * - More and the Phone Lines sheets are solid too, and More has a Close.
 *
 * Nothing reaches the chat: /live-api is answered in the page. Audio is the
 * local tone. Screenshots: test-results/phone-sheet/.
 */

const OUT = "test-results/phone-sheet";
mkdirSync(OUT, { recursive: true });
const SHOW = communityKey({
  archiveIdentifier: "ultimate-ultimate-art-bell-collection",
  fileName: "1992-12-12 - Coast to Coast AM with Art Bell - Area 51 - John Lear - Bob Lazar.mp3",
})!;
const SIZES = [
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
] as const;

async function tunedIn(page: Page, baseURL: string, look: string): Promise<void> {
  test.setTimeout(120_000);
  await page.route(/archive\.org\/.*\.mp3|archive\.org\/download\/|\/mirror\/(?!manifest|magnet)/, (route) => serveFixture(route, true));
  await page.route("**/live-api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() !== "GET") return route.fulfill({ json: { ok: true } });
    if (path.endsWith("/stream")) return route.fulfill({ status: 503, body: "" });
    return route.fulfill({ status: 404, json: { error: "test" } });
  });
  await page.context().addCookies([{ name: "hd_look", value: look, domain: new URL(baseURL).hostname, path: "/", sameSite: "Lax" }]);
  await page.addInitScript(() => {
    try {
      localStorage.setItem("hd-not-counted", "1");
      localStorage.setItem("hd-swipe-tip-seen", "1");
    } catch {
      /* storage blocked */
    }
  });
  await page.goto("/live");
  await expect(page.locator("#app-loading")).toBeHidden({ timeout: 30_000 });
  const tune = page.getByTestId("live-tune-in").first();
  if (await tune.isVisible({ timeout: 10_000 }).catch(() => false)) {
    await tune.click({ timeout: 10_000 });
  } else {
    // A build with no station program (the e2e database): a show from the
    // Library, then the Live tab, so the Live page is what lies beneath.
    await page.goto(`/library?show=${encodeURIComponent(SHOW)}`);
    const play = page.getByRole("button", { name: /^▶ Play$/ }).filter({ visible: true }).first();
    await play.click({ timeout: 30_000 });
    const closeDetail = page.getByRole("button", { name: "Close detail" }).filter({ visible: true }).first();
    if (await closeDetail.isVisible().catch(() => false)) await closeDetail.click();
    await page.getByRole("button", { name: "Live" }).filter({ visible: true }).first().click({ timeout: 10_000 });
  }
  await page.waitForTimeout(2_000);
  // The local tone is not the station's file; a dialog about it is the
  // fixture's, not the page's. Close it and keep the player.
  const close = page.getByRole("button", { name: "Close" }).filter({ visible: true }).first();
  if (await close.isVisible().catch(() => false)) await close.click({ timeout: 5_000 });
  await page.waitForTimeout(300);
}

for (const look of ["win98", "night"] as const) {
  for (const size of SIZES) {
    test(`${look} at ${size.width}: the Now Playing sheet is opaque, clear of the tab bar, Level's note inline`, async ({ page, baseURL, isMobile, browserName }) => {
      test.skip(!isMobile, "a phone");
      await page.setViewportSize(size);
      await tunedIn(page, baseURL!, look);
      await page.getByRole("button", { name: "Expand player" }).filter({ visible: true }).first().click({ timeout: 10_000 });
      const sheet = page.getByRole("dialog", { name: "Now playing" });
      await expect(sheet).toBeVisible();
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${OUT}/${browserName}-${look}-${size.width}.png` });

      const report = await page.evaluate(() => {
        const el = document.querySelector('[role="dialog"][aria-label="Now playing"]') as HTMLElement;
        const r = el.getBoundingClientRect();
        const bg = getComputedStyle(el).backgroundColor;
        const foreign: string[] = [];
        // The tab bar: the fixed box at the foot of the screen, whatever the look.
        let bar = document.elementFromPoint(innerWidth / 2, innerHeight - 4) as HTMLElement | null;
        while (bar && getComputedStyle(bar).position !== "fixed") bar = bar.parentElement;
        const barTop = bar && !el.contains(bar) && bar !== el ? bar.getBoundingClientRect().top : innerHeight - 48;
        for (let y = r.top + 8; y < Math.min(r.bottom, barTop) - 4; y += 24) {
          for (let x = r.left + 8; x < r.right - 4; x += 30) {
            const hit = document.elementFromPoint(x, y);
            if (hit && !el.contains(hit)) foreign.push(`${Math.round(x)},${Math.round(y)} ${hit.tagName}.${String(hit.className).slice(0, 60)} "${(hit.textContent ?? "").trim().slice(0, 30)}"`);
          }
        }
        const sleep = [...el.querySelectorAll("button")].find((b) => /sleep timer/i.test(b.getAttribute("aria-label") ?? ""));
        const sleepBottom = sleep ? sleep.getBoundingClientRect().bottom : null;
        const ios = [...el.querySelectorAll("*")].find((n) => n.children.length === 0 && /Not on iPhone or iPad yet/.test(n.textContent ?? "")) as HTMLElement | undefined;
        let iosStyle: { position: string; bg: string } | null = null;
        if (ios) {
          let n: HTMLElement | null = ios;
          let pos = "static";
          while (n && n !== el) {
            const p = getComputedStyle(n).position;
            if (p === "absolute" || p === "fixed") pos = p;
            n = n.parentElement;
          }
          iosStyle = { position: pos, bg: getComputedStyle(ios).backgroundColor };
        }
        const scope = !!el.querySelector("canvas");
        const level = !!el.querySelector(".hd-dsp");
        return { bg, foreign: foreign.slice(0, 12), foreignCount: foreign.length, barTop, sleepBottom, iosStyle, scope, level };
      });
      console.log(JSON.stringify({ browserName, look, w: size.width, ...report }));

      // Opaque: its own background has no transparency.
      expect(report.bg, "the sheet's background").toMatch(/^rgb\(/);
      // Nothing of the page beneath is above it anywhere.
      expect(report.foreign, "points of the sheet that hit something else").toEqual([]);
      // The speed and sleep row clears the tab bar.
      expect(report.sleepBottom, "the sleep timer button").not.toBeNull();
      expect(report.sleepBottom!, "the sleep timer clears the tab bar").toBeLessThanOrEqual(report.barTop);
      // On an iPhone: no Level (it cannot run there) and no scope (Safari drew
      // a dead line); elsewhere both stay.
      const iphone = /iPhone/.test(await page.evaluate(() => navigator.userAgent));
      expect(report.iosStyle, "Level's iPhone note").toBeNull();
      expect(report.level, "Level on the sheet").toBe(!iphone);
      expect(report.scope, "the scope on the sheet").toBe(!iphone);
      // Room to spare above the bar on the smallest phone, not a pixel.
      expect(report.barTop - report.sleepBottom!, "space between the moon row and the tab bar").toBeGreaterThanOrEqual(8);
    });

    test(`${look} at ${size.width}: More and the Phone Lines sheets are solid, More has a Close`, async ({ page, baseURL, isMobile, browserName }) => {
      test.skip(!isMobile, "a phone");
      await page.setViewportSize(size);
      await tunedIn(page, baseURL!, look);
      const solid = (name: string) =>
        page.evaluate((label) => {
          const el = document.querySelector(`[role="dialog"][aria-label="${label}"]`) as HTMLElement | null;
          if (!el) return { found: false, bg: "", blur: "" };
          const cs = getComputedStyle(el);
          return { found: true, bg: cs.backgroundColor, blur: cs.backdropFilter || cs.getPropertyValue("-webkit-backdrop-filter") };
        }, name);

      await page.getByRole("button", { name: "More options" }).filter({ visible: true }).first().click({ timeout: 10_000 });
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${OUT}/${browserName}-${look}-${size.width}-more.png` });
      const m = await solid("Menu");
      expect(m.found, "the More sheet").toBe(true);
      expect(m.bg, "the More sheet's background").toMatch(/^rgb\(/);
      expect(["", "none"]).toContain(m.blur);
      const close = page.getByRole("button", { name: "Close menu" });
      await expect(close).toBeVisible();
      await close.click();
      await expect(page.getByRole("dialog", { name: "Menu" })).toBeHidden({ timeout: 3_000 });

      await page.getByRole("button", { name: "Phone Lines" }).filter({ visible: true }).first().click({ timeout: 10_000 });
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${OUT}/${browserName}-${look}-${size.width}-lines.png` });
      const l = await solid("Phone lines");
      expect(l.found, "the Phone Lines sheet").toBe(true);
      expect(l.bg, "the Phone Lines sheet's background").toMatch(/^rgb\(/);
      expect(["", "none"]).toContain(l.blur);
    });
  }
}
