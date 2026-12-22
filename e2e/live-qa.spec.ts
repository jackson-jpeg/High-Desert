import type { BrowserContext, Page } from "@playwright/test";
import { test, expect, anotherClientAddress, busEventName } from "./fixtures";
import { callToken, rnd } from "./tokens";
import { ownLiveState, recordBeats } from "./own-presence";
import { playFromFixtureMirror } from "./fixture-audio";

/**
 * The Live bugs a real listener hit on 2026-09-25, each as the listener met it.
 *
 * e2e/live.spec.ts and e2e/live-chat.spec.ts passed the whole time these were
 * broken: they checked that two browsers heard the same second and that a line
 * crossed the wire, and never did what a listener does next — rename, refresh,
 * leave, pause, read the label, read the heading. docs/live-qa.md has the list.
 *
 * Needs the chat service behind the same origin (scripts/live-e2e-stack.mjs, as
 * CI runs it). The audio tests never touch archive.org: its audio requests are
 * redirected to the stack's own /mirror, a silent fixture (e2e/fixture-audio.ts),
 * so a stalled archive.org stream on a runner cannot fail them.
 *
 * The presence test lets this page's own heartbeats through to the server — a
 * presence mark that expires in five minutes, never a play — and judges the
 * page by those beats (e2e/own-presence.ts), not by the site-wide count, which
 * a parallel worker can move. Every other stats write is still answered in the
 * page by the fixture.
 */

/** A name the filter refuses, not written here in plain text (the fixtures' rule). */
const REFUSED_NAME = Buffer.from("bmlnZ2VyIGluIEJhcnN0b3c=", "base64").toString("utf8");

/**
 * The audio tests' setup: catch the player's element, and send archive.org's
 * audio to the fixture. After each test, the show must actually have come
 * from /mirror: an idle route would let archive.org back into the pass/fail.
 */
function streamFromFixture() {
  let served: string[] = [];
  test.beforeEach(async ({ page }) => {
    served = await playFromFixtureMirror(page);
    await installProbe(page);
  });
  test.afterEach(async ({}, info) => {
    if (info.status === "skipped") return;
    expect(served.length, "the show was streamed from /mirror, not archive.org").toBeGreaterThan(0);
  });
}

/**
 * The caller tests below are about LiveChat, the Night look's phone lines
 * (`change-name`, `live-message`, `line-label`). Win98, the default look since
 * 418d264, draws them as Notepad with its own ids and menus
 * (notepad-phone-lines.test.tsx, e2e/looks.spec.ts), so these choose Night the
 * way a visitor's device does: the `hd_look` cookie.
 */
async function inNight(context: BrowserContext) {
  const host = new URL(process.env.E2E_BASE_URL!).hostname;
  await context.addCookies([{ name: "hd_look", value: "night", domain: host, path: "/", sameSite: "Lax" }]);
}

async function openLines(page: Page, mobile: boolean) {
  await page.goto("/live");
  // On a phone the lines are a sheet behind the sticky Call in button.
  if (mobile) await page.getByTestId("live-call-in").click();
  await expect(page.getByTestId("you-name")).not.toBeEmpty({ timeout: 30_000 });
}

async function call(page: Page, text: string) {
  await page.getByPlaceholder(/^Call in/).fill(text);
  const posted = page.waitForResponse((r) => r.url().includes("/live-api/messages") && r.request().method() === "POST");
  await page.getByTestId("send").click();
  return posted;
}

async function rename(page: Page, name: string) {
  await page.getByTestId("change-name").click();
  const box = page.getByRole("textbox", { name: "Caller name" });
  await expect(box).toBeVisible();
  await box.fill(name);
  await page.getByTestId("save-name").click();
}

/** Keep hold of the player's detached element from its first real play(). */
async function installProbe(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __hdEl: HTMLMediaElement | null };
    w.__hdEl = null;
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      if (this.src && /^https?:/.test(this.src)) w.__hdEl = this;
      return play.call(this);
    };
  });
}

function element(page: Page) {
  return page.evaluate(() => {
    const el = (window as unknown as { __hdEl: HTMLMediaElement | null }).__hdEl;
    if (!el) return null;
    return { paused: el.paused, currentTime: el.currentTime, src: el.currentSrc || el.getAttribute("src") || "", ready: el.readyState };
  });
}

/**
 * The show a refresh brings back (`userPrefs["last-episode-id"]`). On a first
 * visit the station plays a slot-made episode with no id until the seed
 * settles and it adopts the library row; only then is there one to save.
 */
function savedEpisodeId(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("HighDesertDB");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      return await new Promise<string | null>((resolve) => {
        const req = db.transaction("userPrefs").objectStore("userPrefs").index("key").get("last-episode-id");
        req.onsuccess = () => resolve((req.result as { value?: string } | undefined)?.value ?? null);
        req.onerror = () => resolve(null);
      });
    } finally {
      db.close();
    }
  });
}

/** Where the station is right now, in seconds into the current show, by the server's clock. */
async function stationOffset(page: Page) {
  const s = await (await page.request.get("/api/live/schedule")).json();
  if (!("slot" in s.now)) return null;
  return { offset: (Date.now() - s.now.slot.start) / 1000, fileHash: s.now.slot.fileHash as string };
}

async function tuneIn(page: Page) {
  await page.goto("/live");
  await page.getByTestId("live-tune-in").click();
  await expect.poll(async () => (await element(page))?.paused === false && ((await element(page))?.currentTime ?? 0) > 0, { timeout: 60_000 }).toBe(true);
}

/** The line beside "You're <name> on …" in the phone lines' header. */
const youLine = (page: Page) => page.getByTestId("you-name").locator("xpath=following-sibling::span[1]");

const leaveButton = (page: Page) => page.getByRole("button", { name: "Leave the station" });
const playerButton = (page: Page, name: "Play" | "Pause") => page.getByRole("button", { name, exact: true }).first();

// ---------------------------------------------------------------------------
// 1. Change name
// ---------------------------------------------------------------------------

test("change name: refused and rate-limited names say why inline; a new name is on my next call, in other clients, and after a refresh", async ({ page, browser }, info) => {
  test.setTimeout(120_000);
  const mobile = !!info.project.use.isMobile;
  const other: BrowserContext = await browser.newContext({
    ...info.project.use,
    serviceWorkers: "block",
    extraHTTPHeaders: { "x-forwarded-for": anotherClientAddress(info.workerIndex) },
  });
  try {
    await Promise.all([inNight(page.context()), inNight(other)]);
    const listener = await other.newPage();
    await Promise.all([openLines(page, mobile), openLines(listener, mobile)]);
    const before = (await page.getByTestId("you-name").textContent())!;

    // Too long: the editor says so, rather than a Save button that silently does nothing.
    await rename(page, "A Very Long Caller Name That Goes On Past The Limit");
    await expect(page.getByTestId("name-error")).toContainText(/at most 32/i);
    await page.getByTestId("name-editor").getByRole("button", { name: "Cancel" }).click();

    // Refused by the filter: an inline reason, and the name is unchanged.
    await rename(page, REFUSED_NAME);
    await expect(page.getByTestId("name-error")).toBeVisible();
    await expect(page.getByTestId("name-error")).not.toBeEmpty();
    await page.getByTestId("name-editor").getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByTestId("you-name")).toHaveText(before);

    // A good one.
    const fresh = `Night Clerk in ${rnd().replace(/^./, (c) => c.toUpperCase())}`;
    await rename(page, fresh);
    await expect(page.getByTestId("you-name")).toHaveText(fresh);

    // My next call carries it, on my screen and on theirs.
    const text = `Renamed caller checking in ${callToken()}`;
    expect((await call(page, text)).status()).toBe(201);
    for (const p of [page, listener]) {
      const line = p.getByTestId("live-message").filter({ hasText: text });
      await expect(line.getByTestId("caller-name")).toHaveText(fresh, { timeout: 5_000 });
    }

    // A refresh keeps it.
    await openLines(page, mobile);
    await expect(page.getByTestId("you-name")).toHaveText(fresh);

    // A second change inside ten minutes: an inline wait, not nothing.
    await rename(page, `Day Clerk in ${rnd().replace(/^./, (c) => c.toUpperCase())}`);
    await expect(page.getByTestId("name-error")).toContainText(/10 minutes/);
    await expect(page.getByTestId("you-name")).toHaveCount(0); // still editing, the message beside it
  } finally {
    await other.close();
  }
});

// ---------------------------------------------------------------------------
// 4. A caller's line, and one label format
// ---------------------------------------------------------------------------

test("pressing Change name does not move or resize it (a press that reflows can lose its click)", async ({ page }, info) => {
  await inNight(page.context());
  await openLines(page, !!info.project.use.isMobile);
  const button = page.getByRole("button", { name: "Change name" });
  // Layout, not paint: offset* ignore transforms, so the phone's deliberate
  // scale(0.97) press feedback (which reflows nothing) is not a change here.
  const layout = () =>
    button.evaluate((el: HTMLElement) => [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight]);
  await button.hover();
  const before = await layout();
  await page.mouse.down();
  const pressed = await layout();
  await page.mouse.up();
  expect(pressed).toEqual(before);
});

test("a caller keeps one line across a refresh, and the label reads the same in the header and on every message", async ({ page }, info) => {
  test.setTimeout(90_000);
  const mobile = !!info.project.use.isMobile;
  await inNight(page.context());
  await openLines(page, mobile);
  const header = youLine(page);
  const line = (await header.textContent())!.trim();
  expect(line).toMatch(/^(Line \d+|.+ Line|.+ of the Rockies|First-Time Callers)$/);

  const text = `Which line am I on ${callToken()}`;
  expect((await call(page, text)).status()).toBe(201);
  const mine = page.getByTestId("live-message").filter({ hasText: text });
  await expect(mine.getByTestId("line-label")).toHaveText(line);

  // After a refresh the same call comes back from history, not the live wire.
  await openLines(page, mobile);
  await expect(youLine(page)).toHaveText(line);
  await expect(page.getByTestId("live-message").filter({ hasText: text }).getByTestId("line-label")).toHaveText(line);
});

// ---------------------------------------------------------------------------
// 5 and 6. The studio's heading, and a placeholder that fits
// ---------------------------------------------------------------------------

test("the studio's main heading is the episode title", async ({ page }) => {
  await page.goto("/live");
  const s = await (await page.request.get("/api/live/schedule")).json();
  test.skip(!("slot" in s.now), "between shows: no episode on the air");
  const title: string = s.now.slot.title;
  const episodeTitle = title.includes(" - ") ? title.slice(title.indexOf(" - ") + 3) : title;
  const heading = page.getByRole("heading", { name: episodeTitle, exact: true });
  await expect(heading).toBeVisible({ timeout: 30_000 });
  await expect(heading).toHaveAttribute("data-testid", "live-now-title");
});

test("the call-in placeholder fits its box, whatever the caller is called", async ({ page }, info) => {
  await openLines(page, !!info.project.use.isMobile);
  const name = (await page.getByTestId("you-name").textContent())!;
  const box = page.getByPlaceholder(/^Call in/);
  const fit = await box.evaluate((el: HTMLInputElement) => {
    const cs = getComputedStyle(el);
    const ctx = document.createElement("canvas").getContext("2d")!;
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const room = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    return { placeholder: el.placeholder, needs: Math.ceil(ctx.measureText(el.placeholder).width), room };
  });
  // It fits here...
  expect(fit.needs, `"${fit.placeholder}" in ${fit.room}px`).toBeLessThanOrEqual(fit.room);
  // ...and it cannot grow: a name can be 32 characters, and one that long cut
  // "Call in as Short-Wave Listener in Hawthorn" off at 390 wide and on desktop.
  expect(fit.placeholder).not.toContain(name);
});

// ---------------------------------------------------------------------------
// 2 and 3. Presence, leaving, and pausing — these play real audio
// ---------------------------------------------------------------------------

test.describe("tuned in", () => {
  streamFromFixture();

  test("join, refresh, resume: this page is live to the server; leave: it says so at once", async ({ page }, info) => {
    test.setTimeout(180_000);
    // Its heartbeats are real presence writes, and on production the sampler
    // would record them into Signal Traffic's history. Run it on a local stack.
    test.skip(
      /(^|\.)highdesert\.space$/.test(new URL(process.env.E2E_BASE_URL ?? "http://127.0.0.1").hostname),
      "writes presence: never against production",
    );
    // This page's heartbeats reach the server; nothing else does (see the header).
    await page.route("**/api/stats/heartbeat", (route) => route.continue());
    // Judged on this page's OWN beats (e2e/own-presence.ts). The site-wide live
    // count is distinct clients, every browser in a local run is one client, and
    // another worker tuned in at the same moment used to shift "base + 1".
    const beats = recordBeats(page);
    const liveNow = async () => (await (await page.request.get("/api/stats/now")).json()).live as number;

    await tuneIn(page);
    await expect.poll(() => ownLiveState(beats), { timeout: 30_000 }).toBe("live");
    // This client's own mark is in the window, so the count includes it
    // whatever anyone else is doing; others can only add to it.
    await expect.poll(liveNow, { timeout: 30_000 }).toBeGreaterThanOrEqual(1);

    // A refresh: the show comes back in the bottom player, held, as a new
    // session that is not live until ▶ resumes the station. Waiting on this
    // page's own beat is near-instant, so wait for the adopted row too: a
    // reload before the seed settles has no show to bring back.
    await expect.poll(() => savedEpisodeId(page), { timeout: 60_000 }).not.toBeNull();
    const reloadedAt = beats.length;
    await page.reload();
    await expect.poll(() => ownLiveState(beats, reloadedAt), { timeout: 30_000 }).toBe("not-live");
    await playerButton(page, "Play").click();
    await expect.poll(async () => (await element(page))?.paused === false, { timeout: 60_000 }).toBe(true);
    await expect(leaveButton(page)).toBeVisible();
    await expect.poll(() => ownLiveState(beats, reloadedAt), { timeout: 30_000 }).toBe("live");
    expect(new Set(beats.slice(reloadedAt).map((b) => b.sessionId)).size).toBe(1);
    expect(beats.slice(reloadedAt)[0].sessionId).not.toBe(beats[0].sessionId);
    // And the count on screen includes this page too (the one count, listening, 2026-12-22).
    await expect
      // A phone's one count is the hero's (the Studio box and its count are desktop only, 2026-10-12).
      .poll(async () => Number(await page.getByTestId(info.project.use.isMobile ? "listen-count" : "live-listeners").first().getAttribute("data-listening")), { timeout: 30_000 })
      .toBeGreaterThanOrEqual(1);

    // Leave: said at once by its own beat, not at the next minute's.
    await leaveButton(page).click();
    await expect.poll(() => ownLiveState(beats, reloadedAt), { timeout: 10_000 }).toBe("not-live");
  });

  test("a phone's first screen: one Listen live tap, with the show, its guest and the count, in view, and it plays", async ({ page, serverWrites }, info) => {
    test.skip(!info.project.use.isMobile, "the Listen live card is the phone's");
    test.setTimeout(120_000);
    // What covered the card, recorded as it happens: the toast goes by itself
    // after a few seconds, so a check made later would pass either way.
    await page.addInitScript((settled) => {
      const w = window as unknown as { __seen: { boot: boolean; toast: boolean; settled: boolean } };
      w.__seen = { boot: false, toast: false, settled: false };
      const look = () => {
        if (document.getElementById("boot-container")?.style.display === "flex") w.__seen.boot = true;
        if (document.body?.textContent?.includes("episodes from catalog")) w.__seen.toast = true;
      };
      new MutationObserver(look).observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
      window.addEventListener(settled, () => {
        look();
        w.__seen.settled = true;
      });
    }, busEventName("seed-settled"));
    await page.goto("/live");
    const listen = page.getByTestId("live-tune-in");
    await expect(listen).toBeInViewport({ ratio: 1, timeout: 30_000 });
    await expect(page.locator("#app-loading")).toBeHidden({ timeout: 15_000 });
    const seen = () => page.evaluate(() => (window as unknown as { __seen: { boot: boolean; toast: boolean; settled: boolean } }).__seen);
    await expect.poll(async () => (await seen()).settled, { timeout: 30_000 }).toBe(true);
    // A frame for a toast raised just before the seed settled to reach the page.
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    expect(await seen()).toEqual({ boot: false, toast: false, settled: true });
    await expect(listen).toContainText("Listen live");
    const hero = page.getByTestId("live-hero");
    await expect(hero.getByTestId("live-now-title").or(hero.getByText("Station break"))).toBeVisible();
    await expect(page.getByTestId("listen-count")).toHaveText(/^\d+ listening now$/);
    await listen.tap();
    await expect.poll(async () => (await element(page))?.paused === false && ((await element(page))?.currentTime ?? 0) > 0, { timeout: 60_000 }).toBe(true);
    await expect(listen).toHaveCount(0);
    await expect(leaveButton(page)).toBeVisible();
    // The tap announced a tune-in; it was answered in the page, not by the room.
    await expect.poll(() => serverWrites.includes("/live-api/tuned")).toBe(true);
  });

  test("after Listen live, Call in and the call box stay on screen: under a top inset, toolbar up or down, column scrolled", async ({ page }, info) => {
    test.skip(!info.project.use.isMobile, "Call in is the phone's button");
    test.setTimeout(150_000);
    // A caller on iPhone, 2026-09-30: "after I click Listen live and can hear
    // the show, the Call in button goes too far north and is off the screen."
    // Safari reports no top inset in portrait; an in-app browser (WKWebView)
    // or Chrome on iOS can draw the page under the status bar and report one.
    // env() cannot be set from Playwright, so the inset is given to the one
    // property the app reads it through, --safe-top.
    const INSET = 47;
    await page.addInitScript((px) => {
      document.addEventListener("DOMContentLoaded", () => {
        const s = document.createElement("style");
        s.textContent = `:root { --safe-top: ${px}px !important; }`;
        document.head.appendChild(s);
      });
    }, INSET);
    // By its name, not a test id: the test must run against the build it fails on.
    const callIn = page.getByRole("button", { name: /phone lines are open/i });
    const onScreen = async () =>
      callIn.evaluate((el, inset) => {
        const r = el.getBoundingClientRect();
        const vh = window.visualViewport?.height ?? window.innerHeight;
        return { top: Math.round(r.top), bottom: Math.round(r.bottom), ok: r.height > 0 && r.top >= inset && r.bottom <= vh };
      }, INSET);

    // 664: Safari's toolbar up on a 390 x 844 phone; 750: collapsed.
    for (const height of [664, 750]) {
      await page.setViewportSize({ width: 390, height });
      await page.goto("/live");
      const listen = page.getByTestId("live-tune-in");
      await expect(listen).toBeInViewport({ timeout: 30_000 });
      await listen.tap();
      await expect.poll(async () => (await element(page))?.paused === false, { timeout: 60_000 }).toBe(true);
      await expect(listen).toHaveCount(0);
      expect(await onScreen(), `Call in after Listen live at ${height}`).toMatchObject({ ok: true });

      // Scrolled to the end of the column (the day's log, the player below it).
      await callIn.evaluate((el) => {
        for (let p = el.parentElement; p; p = p.parentElement) {
          if (p.scrollHeight > p.clientHeight && getComputedStyle(p).overflowY === "auto") p.scrollTop = p.scrollHeight;
        }
      });
      expect(await onScreen(), `Call in with the column scrolled at ${height}`).toMatchObject({ ok: true });

      // The call box itself, in the sheet.
      await callIn.tap();
      const box = page.getByPlaceholder(/^Call in/);
      await expect(box).toBeVisible({ timeout: 30_000 });
      // Polled: the sheet slides up (animate-glass-sheet), and a measure
      // taken mid-slide has the box below the screen (CI's first run).
      const fits = () =>
        box.evaluate((el, inset) => {
          const r = el.getBoundingClientRect();
          const vh = window.visualViewport?.height ?? window.innerHeight;
          return r.top >= inset && r.bottom <= vh;
        }, INSET);
      await expect.poll(fits, { message: `the call box in the sheet at ${height}`, timeout: 5_000 }).toBe(true);
      await page.getByRole("button", { name: "Close phone lines" }).first().tap();
      await leaveButton(page).tap();
    }
  });

  test("Leave the station stops the audio and clears the player, and it stays cleared after a refresh", async ({ page }) => {
    test.setTimeout(150_000);
    await tuneIn(page);
    await expect(playerButton(page, "Pause")).toBeVisible();
    await leaveButton(page).click();
    await expect.poll(async () => (await element(page))?.paused, { timeout: 5_000 }).toBe(true);
    await expect(page.getByRole("button", { name: /^(Play|Pause)$/ })).toHaveCount(0);
    await expect(page.getByTestId("live-tune-in")).toBeVisible();
    await page.reload();
    await expect(page.getByTestId("live-tune-in")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: /^(Play|Pause)$/ })).toHaveCount(0);
  });

  test("playing a library show while live leaves the station", async ({ page }, info) => {
    test.setTimeout(150_000);
    await tuneIn(page);
    const stationSrc = (await element(page))!.src;
    await page.goto("/library");
    const row = page.getByRole("option").nth(3);
    await expect(row).toBeVisible({ timeout: 30_000 });
    // Each layout's own gesture: a double-click on desktop; on a phone a tap
    // opens the episode sheet, whose ▶ Play starts it. (A tap alone starts
    // nothing, and a reload re-primes the element — so "src changed" is not
    // evidence; the other show must be the one playing. Nor is `!paused`:
    // play() clears it at once, and on 2026-09-28 this test went on 11 ms
    // after the tap, before a byte of the show had loaded. Playing is time
    // moving: currentTime > 0.)
    if (info.project.use.isMobile) {
      await row.click();
      await page.getByRole("button", { name: "▶ Play" }).first().click();
    } else {
      await row.dblclick();
    }
    await expect
      .poll(async () => {
        const el = await element(page);
        return !!el && el.src !== stationSrc && !el.paused && el.currentTime > 0;
      }, { timeout: 30_000 })
      .toBe(true);
    await page.goto("/live");
    await expect(page.getByTestId("live-tune-in")).toBeVisible({ timeout: 30_000 });
    await expect(leaveButton(page)).toHaveCount(0);
  });

  test("pausing from the bottom player stays in the station, paused; resume jumps back to the live position", async ({ page }) => {
    test.setTimeout(150_000);
    await tuneIn(page);
    await playerButton(page, "Pause").click();
    await expect.poll(async () => (await element(page))?.paused, { timeout: 5_000 }).toBe(true);
    await expect(leaveButton(page)).toBeVisible();
    const pausedAt = (await element(page))!.currentTime;

    await page.waitForTimeout(8_000);
    await playerButton(page, "Play").click();
    await expect.poll(async () => (await element(page))?.paused === false, { timeout: 30_000 }).toBe(true);
    await expect(leaveButton(page)).toBeVisible();
    // Back on the station's second, not where it was paused.
    await expect
      .poll(async () => {
        const [el, st] = [await element(page), await stationOffset(page)];
        return el && st ? Math.abs(el.currentTime - st.offset) : Infinity;
      }, { timeout: 30_000 })
      .toBeLessThan(2);
    expect((await element(page))!.currentTime).toBeGreaterThan(pausedAt + 6);
  });
});

// ---------------------------------------------------------------------------
// The first-time listener audit (docs/live-qa.md)
// ---------------------------------------------------------------------------

test("a first visit can find the station from the welcome page; a phone is taken straight there", async ({ page }, info) => {
  await page.goto("/");
  if (!info.project.use.isMobile) await page.getByTestId("welcome-live").click();
  await expect(page).toHaveURL(/\/live$/, { timeout: 15_000 });
  await expect(page.getByTestId("live-tune-in")).toBeVisible({ timeout: 30_000 });
});

test("nothing in the studio is wider than the screen", async ({ page }, info) => {
  await page.goto("/live");
  await expect(page.getByTestId("live-now")).toBeVisible({ timeout: 30_000 });
  const over = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    return [...document.querySelectorAll<HTMLElement>("main *, [role=main] *, body *")]
      .filter((el) => el.closest('[data-testid="live-hero"], [data-testid="phone-lines-preview"], [data-testid="live-now"], [data-testid="live-listeners"], [data-testid="live-clock"], [data-testid="live-up-next"]'))
      .map((el) => el.getBoundingClientRect().right - vw)
      .filter((d) => d > 1).length;
  });
  // The count, the clock, the show and what is next are all on screen.
  expect(over).toBe(0);
  // The count on the first screen: the hero's on a phone, the console's on a desktop.
  await expect(page.getByTestId(info.project.use.isMobile ? "listen-count" : "live-listeners").first()).toBeInViewport();
});

test("a phone's Live screen: the show, why to hear it, one Listen, and the latest calls, without scrolling", async ({ page }, info) => {
  test.skip(!info.project.use.isMobile, "the phone's screen");
  await page.goto("/live");
  const listen = page.getByTestId("live-tune-in");
  await expect(listen).toBeInViewport({ ratio: 1, timeout: 30_000 });
  // One way in: the studio below has no Tune in of its own.
  await expect(listen).toHaveCount(1);
  await expect(page.getByRole("button", { name: /^(Tune in|Listen live)/ })).toHaveCount(1);
  // The phone lines are visible without hunting: the latest calls, on the first screen.
  const preview = page.getByTestId("phone-lines-preview");
  await expect(preview).toBeInViewport({ timeout: 30_000 });
  // ...and the call box is one tap away.
  await preview.click();
  await expect(page.getByPlaceholder(/^Call in/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("you-name")).not.toBeEmpty({ timeout: 30_000 });
});

test("the Phone Lines tab, in Radio's old place, opens the lines from anywhere", async ({ page }, info) => {
  test.skip(!info.project.use.isMobile, "a phone's tab");
  await page.goto("/library");
  // Night's tab bar tab, or Win98's taskbar button (the default look): one URL either way.
  const tab = page.locator('nav button[data-nav="phone-lines"], [data-testid="w98-task-phone-lines"]').first();
  await expect(tab).toBeVisible({ timeout: 30_000 });
  await tab.click();
  await expect(page).toHaveURL(/\/live$/, { timeout: 15_000 });
  await expect(page.getByPlaceholder(/^Call in/)).toBeVisible({ timeout: 30_000 });
  // Closed, it stays closed: the URL no longer asks for it.
  await page.getByRole("button", { name: "Close phone lines" }).first().click();
  await page.reload();
  await expect(page.getByTestId("live-tune-in")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByPlaceholder(/^Call in/)).toHaveCount(0);
});

test("desktop: the call-in box is on screen and the newest call is in view", async ({ page }, info) => {
  test.skip(!!info.project.use.isMobile, "the phone opens the lines in a sheet");
  await inNight(page.context());
  await page.goto("/live");
  const box = page.getByPlaceholder(/^Call in/);
  await expect(box).toBeInViewport({ timeout: 30_000 });
  const calls = page.getByTestId("live-message");
  await expect(calls.first()).toBeVisible({ timeout: 30_000 });
  await expect(calls.last()).toBeInViewport();
});

test.describe("tuned in, the station owns the playhead", () => {
  streamFromFixture();

  test("a seek while live is refused with a reason, not undone ten seconds later", async ({ page }, info) => {
    test.skip(!!info.project.use.isMobile, "the ±15/+30 buttons are the desktop player's");
    test.setTimeout(150_000);
    await tuneIn(page);
    await page.getByRole("button", { name: "Seek forward 30 seconds" }).first().click();
    await expect(page.getByText(/You're listening live: everyone hears the same second/).first()).toBeVisible();
    const [el, st] = [await element(page), await stationOffset(page)];
    expect(Math.abs(el!.currentTime - st!.offset)).toBeLessThan(3);
  });
});
