"use client";

import { useEffect, useState } from "react";
import { NightDrive } from "./NightDrive";
import { NIGHT_DRIVE_ON } from "@/lib/drive/flag";
import { readSaver, SAVER_EVENT, type SaverPrefs } from "@/lib/drive/saver-prefs";
import { useMediaQuery, DESKTOP_QUERY } from "@/hooks/useMediaQuery";
import { usePlayerStore } from "@/stores/player-store";

/**
 * The screen saver (docs/night-drive.md): on a desktop only, only if the
 * listener turned it on in Display Properties, and only while a show plays
 * and nobody has touched the page for the minutes they chose. Night Drive
 * over the whole desk, silent, the show playing on underneath untouched.
 * Any input goes back to the desk. Never on a phone, so it never covers a
 * phone's player.
 */
export function ScreenSaver({ forced, onDone }: { forced?: boolean; onDone?: () => void }) {
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const [prefs, setPrefs] = useState<SaverPrefs>({ on: false, wait: 3 });
  const [on, setOn] = useState(false);

  useEffect(() => {
    const read = () => setPrefs(readSaver());
    read();
    window.addEventListener(SAVER_EVENT, read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener(SAVER_EVENT, read);
      window.removeEventListener("storage", read);
    };
  }, []);

  useEffect(() => {
    if (!NIGHT_DRIVE_ON || !desktop || !prefs.on) return;
    let last = Date.now();
    const touch = () => {
      last = Date.now();
    };
    const events = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;
    for (const e of events) window.addEventListener(e, touch, { passive: true, capture: true });
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return touch();
      if (!usePlayerStore.getState().playing) return touch();
      if (Date.now() - last >= prefs.wait * 60_000) setOn(true);
    }, 5_000);
    return () => {
      clearInterval(timer);
      for (const e of events) window.removeEventListener(e, touch, { capture: true });
    };
  }, [desktop, prefs.on, prefs.wait]);

  if (!NIGHT_DRIVE_ON) return null;
  if (!(on || forced)) return null;
  return (
    <NightDrive
      mode="saver"
      onExit={() => {
        setOn(false);
        onDone?.();
      }}
    />
  );
}
