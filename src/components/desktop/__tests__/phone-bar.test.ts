import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * A phone's bottom bar, both looks (views plan batch 3, 2026-12-17: "slimmer
 * taskbar with icons, no stacked bars"). Win98's taskbar and Night's tabs are
 * one height, --hd-phone-bar, and the mini player sits exactly on it. The
 * player used to sit on a literal 56px while each bar kept its own figure, so
 * a bar slimmer than 56 would leave a strip of page between the two, and a
 * taller one would hide the player's lower edge.
 *
 * The heights are CSS, so this reads the source: jsdom computes no layout.
 * The e2e read-back (e2e/phone-chrome.spec.ts, "the player sits on the bar")
 * measures the same thing in a browser.
 */

const read = (p: string) => readFileSync(path.resolve(process.cwd(), p), "utf8");
const globals = read("src/app/globals.css");
const shell = read("src/components/desktop/DesktopShell.tsx");
const night = read("src/styles/look-night.css");
const win98 = read("src/styles/look-win98.css");
const taskbar = read("src/components/looks/win98/Taskbar.tsx");

describe("the phone's bottom bar", () => {
  it("is one figure, slimmer than before, and still a 44 px target", () => {
    const m = globals.match(/--hd-phone-bar:\s*(\d+)px;/);
    expect(m).not.toBeNull();
    const px = Number(m![1]);
    const touch = Number(globals.match(/--spacing-touch:\s*(\d+)px;/)![1]);
    expect(px).toBeGreaterThanOrEqual(touch);
    expect(px).toBeLessThan(56);
  });

  it("the mini player sits on it, in both looks", () => {
    expect(shell).toContain("fixed bottom-[calc(var(--hd-phone-bar)+var(--safe-bottom))]");
    expect(shell).not.toMatch(/bottom-\[calc\(\d+px\+var\(--safe-bottom\)\)\]/);
    // Win98's full-screen player stops at the taskbar's top edge.
    const full = win98.match(/\.hd-w98-amp-full\s*\{[^}]*\}/)![0];
    expect(full).toContain("bottom: calc(var(--hd-phone-bar) + var(--safe-bottom));");
  });

  it("Win98's taskbar is that tall on a phone", () => {
    // Its slot adds a 1 px top edge (look-win98.css), inside the figure.
    expect(taskbar).toContain('isMobile ? "h-[calc(var(--hd-phone-bar)-1px)]');
    expect(win98).toMatch(/\.hd-w98-taskbar-slot \{[^}]*border-top: 1px solid/);
  });

  it("Night's tabs are that tall on a phone, never a min-height of their own", () => {
    // The phone's rule: the one under the phone query (useMediaQuery's DESKTOP_QUERY failing; the
    // desktop's comes first).
    const phone = night.slice(night.indexOf("@media not ((min-width: 768px) and (not ((max-height: 500px) and (pointer: coarse)))) {\n    nav:has(+ #hd-main) {"));
    const rule = phone.match(/nav:has\(\+ #hd-main\) > button \{[^}]*\}/)![0];
    // Less the bar's own 1 px top edge, so the whole bar is the figure.
    expect(rule).toContain("height: calc(var(--hd-phone-bar) - 1px);");
    expect(phone).toMatch(/nav:has\(\+ #hd-main\) \{[^}]*border-top: 1px solid/);
    expect(rule).toMatch(/min-height:\s*0;/);
    // The tabs' own classes agree with the look's CSS.
    expect(shell).not.toContain("min-h-[52px]");
  });

  it("no phone rule hides the task buttons' icons", () => {
    expect(win98).not.toMatch(/\.hd-w98-task\s*>\s*svg\s*\{[^}]*display:\s*none/);
  });

  it("Win98 on a phone has Night's tab bar, not the taskbar (2026-12-21), in the same height", () => {
    const phone = win98.slice(win98.indexOf("The phone: Night's structure in Win98's colours"));
    expect(phone.length).toBeLessThan(win98.length);
    expect(phone).toMatch(/\.hd-w98-taskbar-slot \{[^}]*display: none/);
    const button = phone.match(/\.hd-w98-tabbar > button \{[^}]*\}/)![0];
    // Its 1 px edge, 2 px top padding and 1 px margin fit inside the bar's
    // figure, and the tab stays a 44 px target.
    expect(button).toContain("height: calc(var(--hd-phone-bar) - 4px);");
    expect(button).toContain("margin-bottom: 1px;");
    expect(shell).toMatch(/data-phone-tabbar=""/);
    expect(shell).toContain('? "hd-w98-tabbar md:hidden"');
  });
});
