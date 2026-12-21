"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { HelpDialog, RunDialog, SafeToTurnOff, ShutDownDialog } from "./Win98Dialogs";
import type { StartAction } from "./start-menu";

const MelsHole = dynamic(() => import("./MelsHole").then((m) => m.MelsHole), { ssr: false });

/** What the phone's More sheet opens in Win98, that the desktop's Start menu opens there. */
export type PhoneStartOverlay = "run" | "help" | "shutdown" | "off" | "mels-hole" | null;

/**
 * Win98's Run..., Help and Shut Down... on a phone (2026-12-21). A phone in
 * Win98 has no taskbar any more (one phone structure for both looks), so the
 * More sheet carries what only the Start menu reached, and the shell draws
 * the dialogs here: the Taskbar that draws them on a desktop is hidden on a
 * phone, and its children with it. Run's `melshole` is still the way into
 * Mel's Hole (no gesture is ever a command).
 */
export function usePhoneStart() {
  const [overlay, setOverlay] = useState<PhoneStartOverlay>(null);
  return { overlay, open: setOverlay, close: () => setOverlay(null) };
}

export function PhoneStartOverlays({
  overlay,
  onOverlay,
  onAbout,
  onDisplay,
}: {
  overlay: PhoneStartOverlay;
  onOverlay: (o: PhoneStartOverlay) => void;
  onAbout: () => void;
  onDisplay: () => void;
}) {
  const router = useRouter();
  const close = () => onOverlay(null);
  const run = (action: StartAction) => {
    close();
    if (action.kind === "route") router.push(action.href);
    else if (action.kind === "about") onAbout();
    else if (action.kind === "display") onDisplay();
    else if (action.kind === "help") onOverlay("help");
    else if (action.kind === "shutdown") onOverlay("shutdown");
  };
  switch (overlay) {
    case "run":
      return (
        <RunDialog
          onClose={close}
          onResult={(r) => {
            if (r.kind === "mels-hole") onOverlay("mels-hole");
            else if (r.kind === "action") run(r.action);
          }}
        />
      );
    case "help":
      return <HelpDialog onClose={close} />;
    case "shutdown":
      return <ShutDownDialog onClose={close} onShutDown={() => onOverlay("off")} />;
    case "off":
      return <SafeToTurnOff onWake={close} />;
    case "mels-hole":
      return <MelsHole onClose={close} />;
    default:
      return null;
  }
}
