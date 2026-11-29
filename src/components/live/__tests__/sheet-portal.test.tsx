import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { LiveChatSheet } from "@/components/live/LiveChatSheet";

/**
 * The phone lines sheet renders at the body, never inside the page
 * (2026-11-29). In place it was inside `#hd-main`, which a Win98 phone
 * isolates (desert.css), so its z-50 counted only inside main and the
 * player bar (fixed, z-20) covered the call box: on an iPhone nobody could
 * type a call. e2e/phone-lines-reach.spec.ts checks the tap itself.
 */
afterEach(cleanup);

describe("LiveChatSheet", () => {
  it("is portalled to the body, out of an isolated main", () => {
    render(
      <main id="hd-main" style={{ isolation: "isolate" }} data-testid="main">
        <LiveChatSheet open onClose={() => {}}>
          <input aria-label="Your call" />
        </LiveChatSheet>
      </main>,
    );
    const sheet = screen.getByTestId("live-chat-sheet");
    expect(screen.getByTestId("main").contains(sheet)).toBe(false);
    expect(sheet.parentElement).toBe(document.body);
    expect(sheet.contains(screen.getByLabelText("Your call"))).toBe(true);
  });

  it("renders nothing while closed", () => {
    render(
      <LiveChatSheet open={false} onClose={() => {}}>
        <input aria-label="Your call" />
      </LiveChatSheet>,
    );
    expect(screen.queryByTestId("live-chat-sheet")).toBeNull();
  });
});
