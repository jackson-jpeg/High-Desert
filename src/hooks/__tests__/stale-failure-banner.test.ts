import { afterEach, describe, expect, it, vi } from "vitest";
import { usePlayerStore } from "@/stores/player-store";
import { installMediaEvents } from "@/hooks/player/media-events";

// On a weak link the watchdog gave up on a start (the failure's words in the
// store) and the element then played: the words stayed up as the player's
// red banner over a show that was playing (2026-12-23).
function setup(paused: boolean) {
  const el = new Audio();
  Object.defineProperty(el, "paused", { configurable: true, get: () => paused });
  const setError = vi.fn((e: string | null) => usePlayerStore.getState().setError(e));
  const stop = installMediaEvents(el, { setPlaying: () => {}, setDuration: () => {}, setError });
  usePlayerStore.getState().setLoadState("failed", "stall");
  usePlayerStore.getState().setError("This broadcast isn't coming through.");
  return { el, setError, stop };
}

describe("a failure the show then played through", () => {
  let stop = () => {};
  afterEach(() => {
    stop();
    usePlayerStore.getState().setError(null);
  });

  it("clears the failure's words once the element is really playing", () => {
    const s = setup(false);
    stop = s.stop;
    s.el.dispatchEvent(new Event("playing"));
    expect(usePlayerStore.getState().error).toBeNull();
    expect(usePlayerStore.getState().loadState).toBe("playing");
  });

  it("control: data arriving (canplay) on a paused element is not playing, and the words stay", () => {
    const s = setup(true);
    stop = s.stop;
    s.el.dispatchEvent(new Event("canplay"));
    s.el.dispatchEvent(new Event("playing"));
    expect(usePlayerStore.getState().error).toBe("This broadcast isn't coming through.");
  });
});
