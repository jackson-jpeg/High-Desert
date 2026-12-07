import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";

/**
 * Sync with Another Device (docs/sync.md): making a code shows it, a typed
 * code that is not one is refused before anything is sent, a failure says
 * why, the More sheet and the File menu open it, and a browser with a code
 * syncs by itself after the page settles.
 */

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const client = vi.hoisted(() => ({
  syncNow: vi.fn(),
  saved: null as string | null,
}));
vi.mock("@/services/sync/sync-client", async (orig) => {
  const real = await orig<typeof import("@/services/sync/sync-client")>();
  return {
    ...real,
    syncNow: client.syncNow,
    savedSyncCode: () => client.saved,
    lastSyncedAt: () => null,
    deleteSyncBox: vi.fn(async () => true),
  };
});
// The favorites count the one-time offer watches (an indexed count in the app).
const favs = vi.hoisted(() => ({ n: 0 }));
vi.mock("dexie-react-hooks", () => ({ useLiveQuery: (fn: () => unknown) => fn() }));
vi.mock("@/db", () => ({ db: { episodes: { where: () => ({ above: () => ({ count: () => favs.n }) }) } } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/live" }));

const { SyncHost, openSync, AUTO_SYNC_DELAY_MS } = await import("../SyncDialog");
const { NUDGE_KEY, syncLink } = await import("@/services/sync/sync-link");
const jsQR = (await import("jsqr")).default;

/** Read the drawn QR back the way a camera would: rasterize the SVG path and decode it. */
function scanQr(svg: SVGElement): string | null {
  const size = Number(svg.getAttribute("viewBox")!.split(" ")[2]);
  const scale = 6;
  const px = size * scale;
  const rgba = new Uint8ClampedArray(px * px * 4).fill(255);
  const d = svg.querySelector("path")!.getAttribute("d")!;
  for (const m of d.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) {
    const [x, y] = [Number(m[1]), Number(m[2])];
    for (let dy = 0; dy < scale; dy++)
      for (let dx = 0; dx < scale; dx++) {
        const i = ((y * scale + dy) * px + x * scale + dx) * 4;
        rgba[i] = rgba[i + 1] = rgba[i + 2] = 0;
      }
  }
  return jsQR(rgba, px, px)?.data ?? null;
}
const DASH = "—";

let root: Root;
let host: HTMLDivElement;
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const settle = async () => {
  for (let i = 0; i < 3; i++) await act(async () => new Promise((r) => setTimeout(r, 0)));
};

beforeEach(() => {
  client.syncNow.mockReset();
  client.saved = null;
  favs.n = 0;
  localStorage.clear();
  window.history.replaceState(null, "", "/live");
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("Sync with Another Device", () => {
  it("Make a sync code syncs once and shows the code to type on the other device", async () => {
    client.syncNow.mockImplementation(async () => ({ ok: true, merged: null, at: 1_800_000_000_000 }));
    act(() => root.render(createElement(SyncHost)));
    act(() => openSync());
    expect(q("sync")!.textContent).not.toContain(DASH);
    await act(async () => q("sync-make")!.click());
    await settle();
    expect(client.syncNow).toHaveBeenCalledTimes(1);
    const [bare, opts] = client.syncNow.mock.calls[0];
    expect(bare).toMatch(/^[0-9A-HJKMNP-TV-Z]{20}$/);
    expect(opts).toEqual({ mustExist: false });
    expect(q("sync-code")!.textContent).toBe(`HD-${bare.match(/.{4}/g).join("-")}`);
    expect(q("sync-note")!.textContent).toBe("Synced.");
    expect(q("sync")!.textContent).not.toContain(DASH);
    // The same code as a link and a QR code a phone's camera reads back.
    const link = syncLink(bare, window.location.origin);
    expect(link).toBe(`${window.location.origin}/sync#HD-${bare.match(/.{4}/g).join("-")}`);
    expect(q("sync-link")!.getAttribute("href")).toBe(link);
    expect(scanQr(q("sync-qr") as unknown as SVGElement)).toBe(link);
  });

  it("opening a sync link connects this device to that code and takes the code out of the address bar", async () => {
    client.syncNow.mockImplementation(async () => ({ ok: true, merged: null, at: 1 }));
    window.history.replaceState(null, "", "/sync#HD-7K3M-0Q1Z-Z8AB-CDEF-GH1J");
    act(() => root.render(createElement(SyncHost)));
    await settle();
    expect(client.syncNow).toHaveBeenCalledTimes(1);
    expect(client.syncNow).toHaveBeenCalledWith("7K3M0Q1ZZ8ABCDEFGH1J", { mustExist: true });
    expect(window.location.pathname).toBe("/sync");
    expect(window.location.hash).toBe("");
    expect(q("sync-code")!.textContent).toBe("HD-7K3M-0Q1Z-Z8AB-CDEF-GH1J");
    // Control: the same fragment on another page is not a sync link.
    act(() => root.unmount());
    root = createRoot(host);
    client.syncNow.mockClear();
    window.history.replaceState(null, "", "/library#HD-7K3M-0Q1Z-Z8AB-CDEF-GH1J");
    act(() => root.render(createElement(SyncHost)));
    await settle();
    expect(client.syncNow).not.toHaveBeenCalled();
    expect(q("sync")).toBeNull();
  });

  it("offers sync once, at 5 favorites, to a browser with no code", async () => {
    favs.n = 4;
    act(() => root.render(createElement(SyncHost)));
    expect(q("sync-nudge")).toBeNull();
    act(() => root.unmount());
    root = createRoot(host);
    favs.n = 5;
    act(() => root.render(createElement(SyncHost)));
    expect(q("sync-nudge")).not.toBeNull();
    expect(localStorage.getItem(NUDGE_KEY)).not.toBeNull();
    expect(q("sync-nudge")!.textContent).not.toContain(DASH);
    act(() => q("sync-nudge-open")!.click());
    expect(q("sync-nudge")).toBeNull();
    expect(q("sync")).not.toBeNull();
    // Never again in this browser.
    act(() => root.unmount());
    root = createRoot(host);
    favs.n = 9;
    act(() => root.render(createElement(SyncHost)));
    expect(q("sync-nudge")).toBeNull();
    // Control: a browser that already syncs is never offered it.
    act(() => root.unmount());
    root = createRoot(host);
    localStorage.clear();
    client.saved = "7K3M0Q1ZZ8ABCDEFGH1J";
    act(() => root.render(createElement(SyncHost)));
    expect(q("sync-nudge")).toBeNull();
  });

  it("is a top-level Start item and a button on Stats > You", async () => {
    const { startMenuItems } = await import("@/components/looks/win98/start-menu");
    const items = startMenuItems({ isAdmin: false, isMobile: true });
    expect(items.find((i) => i.id === "sync")?.action).toEqual({ kind: "sync" });
    const fs = await import("node:fs");
    expect(fs.readFileSync("src/components/looks/win98/Taskbar.tsx", "utf8")).toMatch(/case "sync":\s*return openSync\(\);/);
    const { SyncCard } = await import("@/components/stats/SyncCard");
    act(() => root.render(createElement("div", null, createElement(SyncHost), createElement(SyncCard))));
    expect(q("sync")).toBeNull();
    expect(q("stats-sync")!.textContent).not.toContain(DASH);
    act(() => q("stats-sync-open")!.click());
    expect(q("sync")).not.toBeNull();
    expect(fs.readFileSync("src/app/[look]/(desktop)/stats/page.tsx", "utf8")).toContain("<SyncCard />");
  });

  it("a typed code that is not one is refused before anything is sent; a real one must already exist", async () => {
    client.syncNow.mockImplementation(async () => ({ ok: false, reason: "no-box" }));
    act(() => root.render(createElement(SyncHost)));
    act(() => openSync());
    const input = q("sync-enter") as HTMLInputElement;
    const type = (v: string) => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      act(() => {
        set.call(input, v);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
    };
    type("hello");
    await act(async () => q("sync-join")!.click());
    expect(client.syncNow).not.toHaveBeenCalled();
    expect(q("sync-note")!.getAttribute("role")).toBe("alert");
    type("hd-7k3m-0q1z-z8ab-cdef-gh1j");
    await act(async () => q("sync-join")!.click());
    await settle();
    expect(client.syncNow).toHaveBeenCalledWith("7K3M0Q1ZZ8ABCDEFGH1J", { mustExist: true });
    expect(q("sync-note")!.textContent).toContain("No synced library has that code");
    expect(q("sync-code")).toBeNull();
  });

  it("a browser with a code syncs by itself once the page settles; one without never does", async () => {
    vi.useFakeTimers();
    client.syncNow.mockImplementation(async () => ({ ok: true, merged: null, at: 1 }));
    act(() => root.render(createElement(SyncHost)));
    act(() => vi.advanceTimersByTime(AUTO_SYNC_DELAY_MS + 1));
    expect(client.syncNow).not.toHaveBeenCalled();
    act(() => root.unmount());
    root = createRoot(host);
    client.saved = "7K3M0Q1ZZ8ABCDEFGH1J";
    act(() => root.render(createElement(SyncHost)));
    act(() => vi.advanceTimersByTime(AUTO_SYNC_DELAY_MS - 1));
    expect(client.syncNow).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(2));
    expect(client.syncNow).toHaveBeenCalledWith("7K3M0Q1ZZ8ABCDEFGH1J");
  });

  it("is in the phone's More sheet and the desktop File menu", async () => {
    const { MobileMenuSheet } = await import("@/components/mobile/MobileMenuSheet");
    act(() => root.render(createElement("div", null,
      createElement(SyncHost),
      createElement(MobileMenuSheet, { open: true, onClose: () => {}, isAdmin: false, onAbout: () => {}, onExportData: () => {}, onImportData: () => {} }),
    )));
    expect(q("sync")).toBeNull();
    act(() => q("more-sync")!.click());
    expect(q("sync")).not.toBeNull();
    const fs = await import("node:fs");
    expect(fs.readFileSync("src/hooks/useShellMenus.ts", "utf8")).toMatch(/label: "Sync with Another Device\.\.\.", onClick: openSync/);
  });
});
