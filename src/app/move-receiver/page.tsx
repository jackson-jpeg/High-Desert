"use client";

import { useEffect, useSyncExternalStore } from "react";
import { installReceiver, receiveMove } from "@/services/origin-move/receiver";
import { receiveHandoff } from "@/services/origin-move/handoff";
import { wwwOriginFor } from "@/services/origin-move/protocol";
import { PALETTE } from "@/lib/palette";

/**
 * The bare half of the www to bare move. In a frame on www: one listener,
 * nothing to see. At top level (WebKit's hand-off, handoff.ts): one line
 * while the library moves, then back to www.
 */
const noop = () => () => {};

export default function MoveReceiverPage() {
  // Top level, not in a frame: known only in the browser (false on the server).
  const topLevel = useSyncExternalStore(noop, () => window.parent === window, () => false);
  useEffect(() => {
    if (window.parent !== window) return installReceiver();
    const receive = async (msg: Parameters<typeof receiveMove>[0]) => {
      const r = await receiveMove(msg, window.localStorage);
      if (r.type !== "hd-move-result") return { ok: false, reason: "no-result" };
      return r.ok ? { ok: true } : { ok: false, reason: r.reason };
    };
    void receiveHandoff(window, wwwOriginFor(window.location), receive).then(
      (r) => {
        if (r === "none") window.location.replace("/");
      },
    );
    return undefined;
  }, []);
  if (!topLevel) return null;
  return (
    <p style={{ font: "16px system-ui, sans-serif", padding: "2rem", color: PALETTE.chrome, background: PALETTE.midnight }}>
      Moving your library to highdesert.space. One moment.
    </p>
  );
}
