import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "./fixtures";

/**
 * The call box can be reached on a phone with the player playing
 * (2026-11-29, the lead for Jackson: "on an iPhone you can't type in the
 * chat"). At 375x812 the Win98 Phone Lines window's "Call in..." field and
 * its Call in button sat under the mini player: `#hd-main` is isolated on a
 * Win98 phone (desert.css, UI push 1b), so the sheet's z-50 counted only
 * inside main and the fixed player bar (z-20) won. The sheet is portalled to
 * the body now (LiveChatSheet.tsx).
 *
 * At 375x812 and 390x844, both looks, with the station tuned in and playing:
 * `elementFromPoint` at the centre of the call field, the Call in button
 * and the "Calling from" field returns that element, and the field takes
 * typing. Chromium (`mobile`) and WebKit (`iphone`, E2E_WEBKIT=1). The chat service is not here (a local build): its stream gets one
 * hello and ends. Audio is the station's quiet loop, so nothing real is
 * fetched. Screenshots: test-results/phone-lines-reach/<look>-<w>.png.
 */

const OUT = "test-results/phone-lines-reach";
mkdirSync(OUT, { recursive: true });
// The station's quiet loop, repeated (MP3 frames concatenate) to a few
// minutes: a stand-in that ended in seconds read as an empty file on WebKit
// ("Nothing On This Tape") and its dialog covered the page.
const QUIET = Buffer.concat(Array.from({ length: 120 }, () => readFileSync(path.resolve(__dirname, "../public/audio/station-quiet.mp3"))));
const YOU = { name: "Night Owl", line: "Line 3", place: null, firstCall: false, admin: false };

async function stubChatAndAudio(page: Page) {
  await page.route(/\.mp3(\?|$)|archive\.org\/download|\/mirror\/[0-9a-z]/, (r) => r.fulfill({ status: 200, contentType: "audio/mpeg", body: QUIET }));
  await page.route(/\/live-api\/stream/, (r) =>
    r.fulfill({
      status: 200,
      headers: { "content-type": "text/event-stream", "cache-control": "no-store" },
      body: `event: hello\ndata: ${JSON.stringify({ you: YOU, slowMode: false, recent: [], resumed: false, hidden: [], tuneins: [], archive: [] })}\n\n`,
    }),
  );
  await page.route(/\/live-api\/me/, (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ...YOU, mutedUntil: null, nextNameChangeInS: 0, nextPlaceChangeInS: 0, slowMode: false }) }),
  );
  await page.route(/\/live-api\/(tuned|messages|place|name)/, (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"announced":false}' }));
}

/** What a tap at the centre of `selector` (inside the sheet) lands on. */
async function hitAtCentre(page: Page, selector: string) {
  return page.evaluate((sel) => {
    const el = document.querySelector<HTMLElement>(`[data-testid="live-chat-sheet"] ${sel}`);
    if (!el) return { found: false, self: false, y: -1, hit: "" };
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return { found: true, self: hit === el || el.contains(hit), y: Math.round(r.y), hit: hit ? `${hit.tagName}.${String(hit.className).slice(0, 60)}` : "nothing" };
  }, selector);
}

for (const look of ["win98", "night"] as const) {
  for (const [w, h] of [
    [375, 812],
    [390, 844],
  ] as const) {
    test(`${look} at ${w}x${h}: the call box is on top of the playing player`, async ({ page, context, baseURL }, info) => {
      test.skip(!info.project.name.match(/mobile|iphone/), "a phone's sheet");
      await page.setViewportSize({ width: w, height: h });
      await context.addCookies([{ name: "hd_look", value: look, url: baseURL! }]);
      await stubChatAndAudio(page);
      await page.goto("/live");
      await page.getByTestId("live-tune-in").click();
      const webkit = info.project.name === "iphone";
      if (webkit) {
        // Playwright's WebKit on Linux decodes no MP3, so every show reads as
        // empty there ("Nothing On This Tape", not every time). Close it: the player bar stays
        // loaded with the show, which is the geometry under test. Playing is
        // asserted on Chromium.
        const dialog = page.locator('[role="alertdialog"], [role="dialog"]').filter({ hasText: "Nothing On This Tape" });
        if (await dialog.waitFor({ timeout: 10_000 }).then(() => true, () => false)) {
          await page.keyboard.press("Escape");
          if (await dialog.isVisible()) await dialog.getByRole("button").first().click();
          await expect(dialog).toBeHidden();
        }
      } else {
        // Playing: the player bar is on screen with its pause button.
        await expect(page.getByRole("button", { name: /pause/i }).first()).toBeVisible({ timeout: 20_000 });
      }
      // Opened in the page (a reload would come back held, paused, by design).
      await page.getByTestId("live-call-in").click();
      await expect(page.getByTestId("live-chat-sheet")).toBeVisible({ timeout: 20_000 });
      const field = '[aria-label="Your call"]';
      await expect(page.locator(`[data-testid="live-chat-sheet"] ${field}`)).toBeVisible({ timeout: 20_000 });
      // The player is still there (and on Chromium still playing), under the sheet.
      if (!webkit) await expect(page.getByRole("button", { name: /pause/i }).first()).toBeAttached();
      // Both looks draw the phone player bar since 2026-12-21 (Winamp is a
      // desktop's): it must still be on screen under the sheet.
      await expect(page.locator('[data-player="mobile-mini"]').first()).toBeVisible();

      // Polled: the sheet slides up as it opens. Covered for good (the bug) still fails.
      for (const sel of [field, '[data-testid="send"]']) {
        await expect
          .poll(async () => { const r = await hitAtCentre(page, sel); return r.self ? "on top" : `${sel} at y=${r.y} is covered by ${r.hit}`; }, { timeout: 5_000 })
          .toBe("on top");
      }
      if ((await hitAtCentre(page, 'input[placeholder="Optional"]')).found) {
        await expect
          .poll(async () => { const r = await hitAtCentre(page, 'input[placeholder="Optional"]'); return r.self ? "on top" : `Calling from at y=${r.y} is covered by ${r.hit}`; }, { timeout: 5_000 })
          .toBe("on top");
      }

      await page.locator(`[data-testid="live-chat-sheet"] ${field}`).tap();
      await page.keyboard.type("Hello from the desert");
      await expect(page.locator(`[data-testid="live-chat-sheet"] ${field}`)).toHaveValue("Hello from the desert");
      await page.screenshot({ path: `${OUT}/${look}-${w}.png` });
    });
  }
}
