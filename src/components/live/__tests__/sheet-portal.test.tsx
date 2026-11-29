import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { LiveChatSheet } from "@/components/live/LiveChatSheet";

/**
 * The phone lines sheet renders at the body, never inside the page
 * (2026-11-29). In place it was inside `#hd-main`, which a Win98 phone
 * isolates (desert.css), so its z-50 counted only inside main and the
 * player bar (fixed, z-20) covered the call box: on an iPhone nobody could
 * type a call. e2e/phone-lines-reach.spec.ts checks the tap itself.
 */

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let main: HTMLElement;

beforeEach(() => {
  main = document.createElement("main");
  main.id = "hd-main";
  main.style.isolation = "isolate";
  document.body.appendChild(main);
  root = createRoot(main);
});

afterEach(() => {
  act(() => root.unmount());
  main.remove();
});

describe("LiveChatSheet", () => {
  it("is portalled to the body, out of an isolated main", () => {
    act(() => {
      root.render(
        <LiveChatSheet open onClose={() => {}}>
          <input aria-label="Your call" />
        </LiveChatSheet>,
      );
    });
    const sheet = document.querySelector<HTMLElement>('[data-testid="live-chat-sheet"]')!;
    expect(sheet).not.toBeNull();
    expect(main.contains(sheet)).toBe(false);
    expect(sheet.parentElement).toBe(document.body);
    expect(sheet.querySelector('[aria-label="Your call"]')).not.toBeNull();
  });

  it("renders nothing while closed, and leaves nothing behind when it closes", () => {
    act(() => {
      root.render(
        <LiveChatSheet open onClose={() => {}}>
          <input aria-label="Your call" />
        </LiveChatSheet>,
      );
    });
    act(() => {
      root.render(
        <LiveChatSheet open={false} onClose={() => {}}>
          <input aria-label="Your call" />
        </LiveChatSheet>,
      );
    });
    expect(document.querySelector('[data-testid="live-chat-sheet"]')).toBeNull();
  });
});
