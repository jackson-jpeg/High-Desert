import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react";

/**
 * A show page's player bar (ShowTransport.tsx, docs/show-pages.md "One player
 * everywhere"): it reads and moves the page's own element, in the show's
 * seconds, so the browser's controls can be hidden.
 */

const COPY = "https://archive.org/download/art-bell-episodes/edited.mp3";
vi.mock("@/data/better-copies.json", () => ({
  default: [
    {
      fileHash: "archive:x:edited.mp3",
      url: COPY,
      ripSeconds: 900,
      // Rip 120-165 is not in the copy.
      map: [
        [0, 0, 120],
        [120, 165, 735],
      ],
    },
  ],
}));

const { ShowTransport, SHOW_STEP_SEC } = await import("@/components/shows/ShowTransport");
const { SHOW_SWITCH_EVENT } = await import("@/lib/shows/next");

let root: Root;
let host: HTMLDivElement;
let audio: HTMLAudioElement;
let media: { src: string; t: number; duration: number; readyState: number };

function fire(type: string) {
  act(() => {
    audio.dispatchEvent(new Event(type));
  });
}

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  audio = document.createElement("audio");
  audio.id = "show-audio-test";
  media = { src: "https://archive.org/download/x/rip.mp3", t: 0, duration: NaN, readyState: 0 };
  Object.defineProperty(audio, "currentSrc", { get: () => media.src });
  Object.defineProperty(audio, "duration", { get: () => media.duration });
  Object.defineProperty(audio, "readyState", { get: () => media.readyState });
  Object.defineProperty(audio, "currentTime", {
    get: () => media.t,
    set: (v: number) => {
      media.t = v;
    },
  });
  host.appendChild(audio);
  const mount = document.createElement("div");
  host.appendChild(mount);
  root = createRoot(mount);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const render = (duration: number | null) =>
  act(() => root.render(createElement(ShowTransport, { audioId: "show-audio-test", duration })));
const text = (id: string) => host.querySelector(`[data-testid="${id}"]`)!.textContent;
const seekBar = () => host.querySelector<HTMLInputElement>("input.hd-show-seek")!;
const step = (label: RegExp) => [...host.querySelectorAll("button")].find((b) => label.test(b.getAttribute("aria-label") ?? ""))!;

describe("ShowTransport", () => {
  it("shows the catalog's length before anything loads, and waits for the element before it seeks", () => {
    render(10_800);
    expect(text("show-length")).toBe("3:00:00");
    expect(text("show-position")).toBe("0:00");
    expect(seekBar().disabled).toBe(true);
    act(() => step(/Forward/).click());
    expect(media.t).toBe(0);
  });

  it("follows the element's playhead and length", () => {
    render(10_800);
    media.readyState = 1;
    media.duration = 7_200;
    fire("loadedmetadata");
    expect(text("show-length")).toBe("2:00:00");
    expect(seekBar().disabled).toBe(false);
    media.t = 754;
    fire("timeupdate");
    expect(text("show-position")).toBe("12:34");
  });

  it("steps 30 seconds each way, never before the start", () => {
    render(10_800);
    media.readyState = 1;
    media.duration = 7_200;
    media.t = 100;
    fire("loadedmetadata");
    act(() => step(/Forward/).click());
    expect(media.t).toBe(100 + SHOW_STEP_SEC);
    act(() => step(/Back/).click());
    act(() => step(/Back/).click());
    act(() => step(/Back/).click());
    expect(media.t).toBe(40);
    fire("timeupdate");
    for (let i = 0; i < 3; i++) act(() => step(/Back/).click());
    expect(media.t).toBe(0);
  });

  it("speaks the show's seconds for an edited copy: the readout and a step go through the time map", () => {
    render(900);
    media.src = COPY;
    media.readyState = 1;
    media.duration = 855;
    media.t = 130; // the copy's 130 is the rip's 175
    fire("loadedmetadata");
    expect(text("show-position")).toBe("2:55");
    expect(text("show-length")).toBe("15:00");
    act(() => step(/Back/).click()); // show 145 is in the cut: the copy resumes at 120
    expect(media.t).toBe(120);
  });

  it("control: on the rip the element's second is the show's", () => {
    render(900);
    media.readyState = 1;
    media.duration = 900;
    media.t = 175;
    fire("loadedmetadata");
    act(() => step(/Back/).click());
    expect(media.t).toBe(145);
  });

  it("forgets the old show's length when the Next card moves the player on", () => {
    render(10_800);
    media.readyState = 1;
    media.duration = 7_200;
    fire("loadedmetadata");
    media.readyState = 0;
    media.duration = NaN;
    fire(SHOW_SWITCH_EVENT);
    expect(text("show-length")).toBe("--:--");
    expect(seekBar().disabled).toBe(true);
  });
});
