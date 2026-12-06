import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

/**
 * Send feedback (2026-12-06, the call-in lines asked for a small feedback
 * link). The dialog sends the words with the page, the look and the device to
 * our own server and nothing else; About, the phone's More sheet and the
 * desktop Help menu each open it.
 */

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const mobile = vi.hoisted(() => ({ value: false }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/live",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/hooks/useMediaQuery", () => ({ useIsMobile: () => mobile.value, useMediaQuery: () => mobile.value }));

const { FeedbackHost, openFeedback, FEEDBACK_THANKS, FEEDBACK_FAILED } = await import("../FeedbackDialog");
const { AboutDialog } = await import("../AboutDialog");
const { LookProvider } = await import("@/hooks/useLook");

let root: Root;
let host: HTMLDivElement;
let fetchMock: ReturnType<typeof vi.fn>;

const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);

function type(el: HTMLTextAreaElement, value: string) {
  const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
  set.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

beforeEach(() => {
  mobile.value = false;
  fetchMock = vi.fn(async () => new Response('{"ok":true}', { status: 201 }));
  vi.stubGlobal("fetch", fetchMock);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe("Send feedback", () => {
  it("closed until opened; sends the words, the page, the look and the device, then thanks", async () => {
    mobile.value = true;
    act(() => root.render(<LookProvider look="win98"><FeedbackHost /></LookProvider>));
    expect(q("feedback")).toBeNull();
    act(() => openFeedback());
    expect(q("feedback")).not.toBeNull();
    const send = q("feedback-send") as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    act(() => type(q("feedback-text") as HTMLTextAreaElement, "  The 1996 shows skip on my phone.  "));
    expect(send.disabled).toBe(false);
    await act(async () => send.click());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/feedback");
    expect(JSON.parse(String(init.body))).toEqual({ body: "The 1996 shows skip on my phone.", route: "live", look: "win98", device: "phone" });
    expect(q("feedback-sent")?.textContent).toBe(FEEDBACK_THANKS);
    expect(document.body.textContent).not.toMatch(/—/);
  });

  it("a send that fails says so and keeps the words", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 503 }));
    act(() => root.render(<LookProvider look="night"><FeedbackHost /></LookProvider>));
    act(() => openFeedback());
    act(() => type(q("feedback-text") as HTMLTextAreaElement, "hello"));
    await act(async () => (q("feedback-send") as HTMLButtonElement).click());
    expect(document.body.textContent).toContain(FEEDBACK_FAILED);
    expect((q("feedback-text") as HTMLTextAreaElement).value).toBe("hello");
    expect(q("feedback-sent")).toBeNull();
  });

  it("About's Send feedback closes About and opens it (Win98's Start menu reaches About)", () => {
    const onClose = vi.fn();
    act(() =>
      root.render(
        <LookProvider look="win98">
          <FeedbackHost />
          <AboutDialog open onClose={onClose} isAdmin={false} episodeCount={1412} />
        </LookProvider>,
      ),
    );
    expect(q("feedback")).toBeNull();
    act(() => q("about-feedback")!.click());
    expect(onClose).toHaveBeenCalled();
    expect(q("feedback")).not.toBeNull();
  });
});
