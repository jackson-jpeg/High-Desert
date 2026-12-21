import "fake-indexeddb/auto";
import { describe, it, expect, afterEach, beforeEach } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { db } from "@/db";
import { emit } from "@/lib/events";
import { useConfirmedEmpty, markSeedSettled, resetSeedSettledForTests } from "@/hooks/useConfirmedEmpty";

/**
 * "No episodes in the library yet" only for a library that is empty: the
 * seed settled AND the table counts zero (2026-12-21: a first visit saw it
 * while the seed was still landing).
 */
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let host: HTMLDivElement | undefined;
let seen: boolean[] = [];

function Probe({ rows }: { rows: number | undefined }) {
  seen.push(useConfirmedEmpty(rows));
  return null;
}

async function render(rows: number | undefined) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(<Probe rows={rows} />));
}
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });

beforeEach(async () => {
  seen = [];
  resetSeedSettledForTests();
  await db.episodes.clear();
});
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

describe("useConfirmedEmpty", () => {
  it("an empty live read before the seed settles is loading, not empty", async () => {
    await render(0);
    await flush();
    expect(seen.at(-1)).toBe(false);
  });

  it("settled and the table counts zero: empty", async () => {
    await render(0);
    await act(async () => emit("seed-settled"));
    await flush();
    expect(seen.at(-1)).toBe(true);
  });

  it("settled, but the table has rows the live read has not caught up with: still loading", async () => {
    await db.episodes.add({ title: "S", fileName: "s.mp3", fileHash: "archive:c:s.mp3" } as never);
    await render(0);
    await act(async () => emit("seed-settled"));
    await flush();
    expect(seen.at(-1)).toBe(false);
  });

  it("a screen that mounts after the seed settled this page load knows it", async () => {
    markSeedSettled();
    await render(0);
    await flush();
    expect(seen.at(-1)).toBe(true);
  });

  it("rows in the list are never empty", async () => {
    markSeedSettled();
    await render(5);
    await flush();
    expect(seen.every((v) => v === false)).toBe(true);
  });
});
