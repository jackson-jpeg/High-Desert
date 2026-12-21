import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Episode } from "@/db/schema";
import { EpisodeCard } from "@/components/library/EpisodeCard";
import { LookProvider } from "@/hooks/useLook";
import { onHdEvent } from "@/lib/events";
import { itemHeightFor, ITEM_HEIGHT_MOBILE } from "@/hooks/useTextScale";
import type { Look } from "@/lib/look/look";

/**
 * A phone draws the Library as cards in both looks (the lead for Jackson,
 * 2026-12-21: one phone structure, Win98 in its own colours). Win98's dense
 * Details rows on a phone cut every title and guest, and their dates were a
 * monospace in each era's colour. Every row action stays.
 */

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const ep = {
  id: 7,
  fileHash: "archive:coll:7.mp3",
  fileName: "7.mp3",
  archiveIdentifier: "coll",
  title: "Coast to Coast AM - Area 51",
  airDate: "1996-11-02",
  guestName: "Bob Lazar",
  showType: "coast",
  duration: 3 * 3600,
  playCount: 0,
} as unknown as Episode;

function renderIn(look: Look, props: Partial<Parameters<typeof EpisodeCard>[0]> = {}) {
  const card = createElement(EpisodeCard, { episode: ep, onClick: () => {}, ...props });
  act(() => root.render(createElement(LookProvider, { look }, card as ReactNode)));
  return host.querySelector<HTMLElement>('[role="option"]')!;
}

describe("phone library rows: one structure in both looks (2026-12-21)", () => {
  for (const look of ["win98", "night"] as const) {
    it(`${look} draws the phone's card: the date, the episode, the guest and the length, nothing cut to a Details row`, () => {
      const row = renderIn(look);
      expect(row.className).toContain("p-2.5");
      expect(row.className).not.toContain("hd-w98-row");
      expect(row.querySelector('[data-row-layout="w98-details"]')).toBeNull();
      const card = row.querySelector<HTMLElement>(".md\\:hidden")!;
      expect(card.classList.contains("hidden")).toBe(false);
      expect(card.textContent).toContain("Area 51");
      expect(card.textContent).toContain("Bob Lazar");
      expect(card.textContent).toContain("3h 0m");
    });

    it(`${look}: the card's date is the one font in the secondary colour, not a monospace in the era's`, () => {
      const row = renderIn(look);
      const date = row.querySelector<HTMLElement>(".md\\:hidden .hd-card-date")!;
      expect(date.textContent).toBe("Nov 2, 1996");
      expect(date.className).not.toContain("font-mono");
      expect(date.className).not.toContain("hd-era-date");
      expect(date.className).toContain("text-bevel-dark");
    });
  }

  it("keep every row action in Win98: the guest, the star, selection", () => {
    const toggled: Episode[] = [];
    const row = renderIn("win98", { onToggleFavorite: (e) => toggled.push(e), isSelected: true });
    const card = row.querySelector<HTMLElement>(".md\\:hidden")!;
    const guests: string[] = [];
    const off = onHdEvent("show-guest", (g) => guests.push(g));
    act(() => card.querySelector<HTMLElement>('[data-row-action="guest"]')!.click());
    off();
    expect(guests).toEqual(["Bob Lazar"]);
    act(() => card.querySelector<HTMLElement>('[data-row-action="favorite"]')!.click());
    expect(toggled).toEqual([ep]);
    expect(row.getAttribute("aria-selected")).toBe("true");
  });

  it("the list lays a phone's rows out at the card's height, whatever the look", () => {
    expect(itemHeightFor(true, 1)).toBe(ITEM_HEIGHT_MOBILE);
    expect(itemHeightFor(true, 1.3)).toBe(Math.round(ITEM_HEIGHT_MOBILE * 1.3));
    expect(itemHeightFor(false, 1)).not.toBe(ITEM_HEIGHT_MOBILE);
  });
});
