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
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/live" }));

const { SyncHost, openSync, AUTO_SYNC_DELAY_MS } = await import("../SyncDialog");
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
