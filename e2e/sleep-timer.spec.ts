import { mkdirSync } from "node:fs";
import { test, expect, type Page } from "./fixtures";
import { serveFixture } from "./tone-fixture";
import { communityKey } from "../src/lib/utils/community-key";

/**
 * The sleep timer on a phone (2026-12-22). A listener asked in the phone
 * lines: "What happened to sleep timer feature on playback!?" From 2026-12-21
 * both looks share one phone player, whose expanded sheet centred a column
 * taller than the screen with nothing to scroll it; the sleep timer's row sat
 * at its foot, under Level, below the bottom of every phone. It is held here
 * the way a listener meets it: a show playing, the player opened, the moon on
 * screen without scrolling, a preset tapped, the timer running. In both looks,
 * at 375, 390 and 430, and on a desktop.
 *
 * Audio is the local tone (e2e/tone-fixture.ts); the fixture answers every
 * stats write in the page. Screenshots: test-results/sleep-timer/.
 */

const OUT = "test-results/sleep-timer";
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

async function start(page: Page, baseURL: string, look: string): Promise<void> {
  test.setTimeout(120_000);
  await page.route(/archive\.org\/.*\.mp3|archive\.org\/download\/|\/mirror\/(?!manifest|magnet)/, (route) => serveFixture(route, true));
  await page.context().addCookies([{ name: "hd_look", value: look, domain: new URL(baseURL).hostname, path: "/", sameSite: "Lax" }]);
  await page.addInitScript(() => {
    try {
      localStorage.setItem("hd-not-counted", "1");
      localStorage.setItem("hd-swipe-tip-seen", "1");
    } catch {
      /* storage blocked */
    }
  });
  await page.goto(`/library?show=${encodeURIComponent(SHOW)}`);
  await expect(page.locator("#app-loading")).toBeHidden({ timeout: 30_000 });
  const play = page.getByRole("button", { name: /^▶ Play$/ }).filter({ visible: true }).first();
  await expect(play).toBeVisible({ timeout: 30_000 });
  await play.click({ timeout: 10_000 });
  const close = page.getByRole("button", { name: "Close detail" }).filter({ visible: true }).first();
  if (await close.isVisible().catch(() => false)) await close.click({ timeout: 5_000 });
  else await page.keyboard.press("Escape");
}

/** The whole box on screen: a listener can see it and tap it without scrolling. */
async function onScreen(page: Page, name: RegExp | string) {
  const button = page.getByRole("button", { name }).filter({ visible: true }).first();
  await expect(button).toBeVisible();
  const box = (await button.boundingBox())!;
  const vp = page.viewportSize()!;
  expect(box.y, "its top is on screen").toBeGreaterThanOrEqual(0);
  expect(box.y + box.height, "its bottom is on screen").toBeLessThanOrEqual(vp.height);
  expect(box.x, "its left is on screen").toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, "its right is on screen").toBeLessThanOrEqual(vp.width);
  return button;
}

for (const look of ["win98", "night"] as const) {
  for (const size of SIZES) {
    test(`${look} at ${size.width}: the sleep timer is on the phone player and works`, async ({ page, baseURL, isMobile }) => {
      test.skip(!isMobile, "a phone");
      await page.setViewportSize(size);
      await start(page, baseURL!, look);
      await page.getByRole("button", { name: "Expand player" }).filter({ visible: true }).first().click({ timeout: 10_000 });
      const sheet = page.getByRole("dialog", { name: "Now playing" });
      await expect(sheet).toBeVisible();
      await page.waitForTimeout(500);

      const moon = await onScreen(page, "Set sleep timer");
      await moon.click({ timeout: 5_000 });
      // Every preset, the minutes box and Close on screen, none off the side.
      for (const p of ["15m", "30m", "45m", "60m", "90m", "Close sleep timer"]) await onScreen(page, p);
      if (size.width === 390) await page.screenshot({ path: `${OUT}/${look}-390-presets.png` });
      await page.getByRole("button", { name: "30m" }).filter({ visible: true }).first().click({ timeout: 5_000 });
      const running = await onScreen(page, /^Sleep timer: .* remaining/);
      await expect(running).toHaveAccessibleName(/^Sleep timer: (29|30):\d\d remaining/);
      if (size.width === 390) await page.screenshot({ path: `${OUT}/${look}-390-running.png` });
      // Tapping it cancels, and the moon comes back.
      await running.click({ timeout: 5_000 });
      await onScreen(page, "Set sleep timer");
    });
  }

  test(`${look} on a desktop: the sleep timer is in the player`, async ({ page, baseURL, isMobile }) => {
    test.skip(isMobile, "a desktop");
    await start(page, baseURL!, look);
    const moon = await onScreen(page, "Set sleep timer");
    await moon.click({ timeout: 5_000 });
    await page.getByRole("button", { name: "30m" }).filter({ visible: true }).first().click({ timeout: 5_000 });
    await onScreen(page, /^Sleep timer: .* remaining/);
    await page.screenshot({ path: `${OUT}/${look}-desktop-running.png` });
  });
}
