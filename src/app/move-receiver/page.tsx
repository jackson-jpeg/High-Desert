"use client";

import { useEffect, useState } from "react";
import { installReceiver, receiveMove } from "@/services/origin-move/receiver";
import { receiveHandoff } from "@/services/origin-move/handoff";
import { wwwOriginFor } from "@/services/origin-move/protocol";
import { PALETTE } from "@/lib/palette";

/**
 * The bare half of the www to bare move. In a frame on www: one listener,
 * nothing to see. At top level (WebKit's hand-off, handoff.ts): one line
 * while the library moves, then back to www.
 */
export default function MoveReceiverPage() {
  const [topLevel, setTopLevel] = useState(false);
  useEffect(() => {
    if (window.parent !== window) return installReceiver();
    setTopLevel(true);
    void receiveHandoff(window, wwwOriginFor(window.location), (msg) => receiveMove(msg, window.localStorage)).then(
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
