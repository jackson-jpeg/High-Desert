import { mkdirSync } from "node:fs";
import { test, expect, type Page } from "./fixtures";

/**
 * One listener count everywhere (the lead for Jackson, 2026-12-22, option A):
 * everyone playing any show, worded "N listening now", from the one presence
 * feed. Before, one visit read "15 online", "3 listening live" and "5 have the
 * radio on" on three screens.
 *
 * The feed is answered in the page with numbers that are all different
 * (online 9, listening 4, live 2), so a surface reading the wrong one shows.
 * Every presence surface on screen must show 4 and only 4, and no visible text
 * may say "online", "listening live", "here now" or "in the desert" as a count.
 * Both looks; the phone projects (iphone is WebKit, E2E_WEBKIT=1) open More too.
 * Screenshots: test-results/listening-now/.
 */

const OUT = "test-results/listening-now";
mkdirSync(OUT, { recursive: true });
const NOW = { online: 9, listening: 4, live: 2, onAir: [], recent: [] };
const OLD_WORDING = /\b\d+\s*(online|listening live|here now|people are in the desert|have the radio on)\b/i;

async function setUp(page: Page, baseURL: string, look: string): Promise<void> {
  await page.route("**/api/stats/now**", (route) => route.fulfill({ json: NOW }));
  await page.route("**/live-api/**", (route) => {
    if (route.request().method() !== "GET") return route.fulfill({ json: { ok: true } });
    if (new URL(route.request().url()).pathname.endsWith("/stream")) return route.fulfill({ status: 503, body: "" });
    return route.fulfill({ status: 404, json: { error: "test" } });
  });
  await page.context().addCookies([{ name: "hd_look", value: look, domain: new URL(baseURL).hostname, path: "/", sameSite: "Lax" }]);
  await page.addInitScript(() => {
    try {
      localStorage.setItem("hd-not-counted", "1");
      localStorage.setItem("hd-swipe-tip-seen", "1");
      localStorage.setItem("hd-look-offer", "1");
    } catch {
      /* storage blocked */
    }
  });
}

async function checkSurfaces(page: Page, where: string): Promise<string[]> {
  // The feed polls; wait until a surface has the answered numbers.
  await expect.poll(() => page.locator('[data-presence][data-listening="4"]').count(), { timeout: 30_000 }).toBeGreaterThan(0);
  const seen = await page.locator("[data-presence]").evaluateAll((els) =>
    els
      .filter((el) => (el as HTMLElement).offsetParent !== null || getComputedStyle(el).position === "fixed")
      .map((el) => ({
        surface: el.getAttribute("data-presence") ?? "?",
        listening: el.getAttribute("data-listening"),
        text: (el.textContent ?? "").replace(/\s+/g, " ").trim(),
      })),
  );
  for (const s of seen) {
    expect(s.listening, `${where} ${s.surface}`).toBe("4");
    expect(s.text.match(/\d+/g), `${where} ${s.surface}: "${s.text}"`).toEqual(["4"]);
    expect(s.text, `${where} ${s.surface}`).not.toMatch(OLD_WORDING);
  }
  const body = await page.locator("body").innerText();
  expect(body, where).not.toMatch(OLD_WORDING);
  return seen.map((s) => `${s.surface}: ${s.text}`);
}

for (const look of ["win98", "night"] as const) {
  test(`one count, "4 listening now", on every surface (${look})`, async ({ page, baseURL }, info) => {
    test.setTimeout(150_000);
    await setUp(page, baseURL!, look);
    const tag = `${info.project.name}-${look}`;
    const report: string[] = [];
    for (const route of ["/live", "/library", "/stats"]) {
      await page.goto(route);
      await expect(page.locator("#app-loading")).toBeHidden({ timeout: 30_000 });
      report.push(...(await checkSurfaces(page, `${tag} ${route}`)).map((l) => `${route} ${l}`));
      await page.screenshot({ path: `${OUT}/${tag}-${route.slice(1)}.png` });
    }
    if (info.project.use.isMobile) {
      await page.goto("/library");
      await expect(page.locator("#app-loading")).toBeHidden({ timeout: 30_000 });
      await page.getByRole("button", { name: "More options" }).first().click();
      const sheet = page.locator('[data-presence="mobile-sheet"]');
      await expect(sheet).toBeVisible({ timeout: 15_000 });
      await expect(sheet).toContainText("4 listening now");
      await page.screenshot({ path: `${OUT}/${tag}-more.png` });
      report.push("more: 4 listening now");
    }
    expect(report.length).toBeGreaterThan(0);
    info.annotations.push({ type: "surfaces", description: report.join(" | ") });
  });
}
