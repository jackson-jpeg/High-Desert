import { mkdirSync } from "node:fs";
import { DESKTOP_QUERY } from "../src/hooks/useMediaQuery";
import { test, expect, type Page } from "./fixtures";
import { auditLayout, type LayoutProblem } from "./phone-layout";

/**
 * Every route and every menu a phone can open, in both looks, at three phone
 * sizes and one phone held sideways (2026-12-21: Jackson, "test everything
 * every menu", after the new look shipped broken on phones). The rules are in
 * e2e/phone-layout.ts: no sideways scroll, nothing off screen or on top of
 * another control, no cut text, 44 px targets, nothing fixed over the page
 * but the tab bar and the mini player, no desktop scrollbars.
 *
 * On a phone both looks have one structure (the lead's direction): a bottom
 * tab bar, cards, no window frames, no taskbar; Win98 keeps its colours and
 * bevels. Sideways (844 x 390) is a phone too: a short screen with a touch
 * pointer gets the phone's layout (DESKTOP_QUERY).
 *
 * PHONE_SHOTS=<dir> also writes a screenshot of every state there, named
 * <look>-<browser>-<w>x<h>-<state>.png, for a person to look at.
 */

const LOOKS = ["win98", "night"] as const;
type Look = (typeof LOOKS)[number];
const SIZES = [
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 844, height: 390 },
] as const;
const SHOW = "/show/1992-12-12-area-51-john-lear-bob-lazar";
const ROUTES = [
  { path: "/", state: "home" },
  { path: "/library", state: "library" },
  { path: "/library?view=dial", state: "dial" },
  { path: SHOW, state: "show" },
  { path: "/live", state: "live" },
  { path: "/live?lines=1", state: "lines" },
  { path: "/request-line", state: "request-line" },
  { path: "/stats", state: "stats" },
  { path: "/stats/supporters", state: "supporters" },
  { path: "/tonight", state: "tonight" },
  { path: "/shows", state: "shows" },
] as const;
const SHOTS = process.env.PHONE_SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

async function enterLook(page: Page, baseURL: string, look: Look): Promise<void> {
  const host = new URL(baseURL).hostname;
  await page.context().addCookies([{ name: "hd_look", value: look, domain: host, path: "/", sameSite: "Lax" }]);
  await page.addInitScript(() => {
    try {
      localStorage.setItem("hd-milestones-seen", "[2,10,100]");
      // The first-visit offer is allowed to show here: on a phone it must
      // never cover anything, and this is where that is checked.
      if (localStorage.getItem("hd-look-offer") === "e2e") localStorage.removeItem("hd-look-offer");
      localStorage.setItem("hd-swipe-tip-seen", "1"); // SWIPE_TIP_KEY, src/lib/library/swipe-tip.ts
    } catch {
      /* storage blocked */
    }
  });
}

/** Wait for the page to have drawn: the boot screen gone and the layout still. */
async function settle(page: Page): Promise<void> {
  await expect(page.locator("#app-loading")).toBeHidden({ timeout: 30_000 }).catch(() => undefined);
  // The library seeds on a first visit: wait for its rows where there is a list.
  await page
    .locator('[role="listbox"][aria-label="Episodes"] [role="option"]')
    .first()
    .waitFor({ state: "visible", timeout: 8_000 })
    .catch(() => undefined);
  await page.waitForTimeout(1_200);
}

function format(problems: LayoutProblem[]): string {
  return problems.map((p) => `  ${p.rule}: ${p.what} (${p.detail})`).join("\n");
}

async function check(page: Page, info: { project: { name: string } }, look: Look, state: string, scope?: string): Promise<string[]> {
  const vp = page.viewportSize()!;
  if (SHOTS) {
    await page.screenshot({ path: `${SHOTS}/${look}-${info.project.name === "iphone" ? "webkit" : "chromium"}-${vp.width}x${vp.height}-${state}.png` });
  }
  // A phone on its side is a phone (DESKTOP_QUERY): the touch emulation
  // gives it a coarse pointer, so the page answers for itself.
  // Measure what stays on screen, not a sheet still sliding in: wait out
  // every finite animation running now (a busy box ran 380 ms past 400).
  await page
    .evaluate(() =>
      Promise.race([
        Promise.all(
          document
            .getAnimations()
            .filter((a) => a.playState === "running" && Number.isFinite(a.effect?.getTiming().iterations ?? Infinity))
            .map((a) => a.finished.catch(() => undefined)),
        ),
        new Promise((r) => setTimeout(r, 3_000)),
      ]),
    )
    .catch(() => undefined);
  const phone = await page.evaluate((q) => !matchMedia(q).matches, DESKTOP_QUERY);
  const problems = await page.evaluate(auditLayout, { phone, scope });
  return problems.length ? [`${state} at ${vp.width}x${vp.height} (${look}):\n${format(problems)}`] : [];
}

for (const look of LOOKS) {
  for (const size of SIZES) {
    test.describe(`${look} at ${size.width}x${size.height}`, () => {
      test.beforeEach(async ({ page, baseURL, isMobile }) => {
        test.skip(!isMobile, "a phone's layout");
        await page.setViewportSize(size);
        await enterLook(page, baseURL!, look);
      });

      test("every route", async ({ page }, info) => {
        test.setTimeout(240_000);
        const failures: string[] = [];
        for (const r of ROUTES) {
          await page.goto(r.path);
          await settle(page);
          failures.push(...(await check(page, info, look, r.state)));
        }
        expect(failures, failures.join("\n")).toEqual([]);
      });

      test("every menu and sheet", async ({ page }, info) => {
        test.setTimeout(240_000);
        const failures: string[] = [];
        await page.goto("/library");
        await settle(page);

        // The More sheet, and each of its folds.
        await page.locator('[data-nav="more"]').click();
        const sheet = page.getByRole("dialog", { name: "Menu" });
        await expect(sheet).toBeVisible();
        await page.waitForTimeout(500);
        failures.push(...(await check(page, info, look, "more", '[role="dialog"][aria-label="Menu"]')));
        const folds = sheet.locator("[data-more-fold]");
        const n = await folds.count();
        for (let i = 0; i < n; i++) {
          const fold = folds.nth(i);
          const id = (await fold.getAttribute("data-more-fold")) ?? String(i);
          await fold.click();
          const panel = page.locator(`[data-more-panel="${id}"]`);
          await expect(panel).toBeVisible();
          // Measure the panel where it lands, not mid-slide: WebKit on a busy
          // box was still moving it at 400 ms (x 244 of 390, 2026-12-21).
          await panel.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))));
          await page.waitForTimeout(400);
          failures.push(...(await check(page, info, look, `more-${id}`, `[data-more-panel="${id}"]`)));
          await panel.getByRole("button", { name: "Back" }).click();
          await expect(panel).toBeHidden();
        }

        // Display, from the sheet.
        await sheet.getByTestId("more-display").click();
        const display = page.getByRole("dialog").filter({ hasText: /Display|Look/ }).last();
        await expect(display).toBeVisible();
        await page.waitForTimeout(400);
        failures.push(...(await check(page, info, look, "display", '[role="dialog"]:last-of-type')));
        await page.keyboard.press("Escape");

        // The expanded player, from a show started in the list.
        await page.goto("/library");
        await settle(page);
        const row = page.locator('[role="listbox"][aria-label="Episodes"] [role="option"]').first();
        if (await row.isVisible()) {
          await row.click();
          await page.waitForTimeout(800);
          failures.push(...(await check(page, info, look, "detail")));
        }
        expect(failures, failures.join("\n")).toEqual([]);
      });

      test("a show page's More, and what it hands to the app", async ({ page }, info) => {
        test.setTimeout(240_000);
        const failures: string[] = [];
        await page.goto(SHOW);
        await settle(page);
        const tab = page.getByTestId("show-more-tab");
        if (look === "night") {
          // Night's show pages keep their own header; the tab bar is Win98's.
          await expect(tab).toBeHidden();
          return;
        }
        // The fifth tab, a 44 px target in the bar, like the app's More.
        await expect(tab).toBeVisible();
        await tab.click();
        const sheet = page.getByTestId("show-more-sheet");
        await expect(sheet).toBeVisible();
        failures.push(...(await check(page, info, look, "show-more", '[data-testid="show-more-sheet"]')));
        // The sheet sits above the bar and inside the screen.
        const box = (await sheet.boundingBox())!;
        const bar = (await page.getByTestId("show-taskbar").boundingBox())!;
        expect(box.y + box.height).toBeLessThanOrEqual(bar.y + 1);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.width).toBeGreaterThanOrEqual(size.width - 1);
        // Display opens Display over the Library, once: the URL is cleared.
        await sheet.getByRole("link", { name: "Display..." }).click();
        await page.waitForURL(/\/library/);
        const display = page.getByRole("dialog").filter({ hasText: /Display|Look/ }).last();
        await expect(display).toBeVisible();
        await expect.poll(() => new URL(page.url()).searchParams.has("more")).toBe(false);
        await page.waitForTimeout(400);
        failures.push(...(await check(page, info, look, "show-more-display", '[role="dialog"]:last-of-type')));
        // Settings, Help and more opens the app's own More sheet.
        await page.goto(SHOW);
        await settle(page);
        await page.getByTestId("show-more-tab").click();
        await page.getByTestId("show-more-sheet").getByRole("link", { name: "Settings, Help and more" }).click();
        await page.waitForURL(/\/library/);
        await expect(page.getByRole("dialog", { name: "Menu" })).toBeVisible();
        await expect.poll(() => new URL(page.url()).searchParams.has("more")).toBe(false);
        expect(failures, failures.join("\n")).toEqual([]);
      });
    });
  }
}
