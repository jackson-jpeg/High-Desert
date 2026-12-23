/**
 * The screen saver's setting (docs/night-drive.md): off unless the listener
 * turns it on in Display Properties, and the minutes of no input before it
 * comes on while a show plays. Kept in this browser.
 */

import { safeGetItem, safeSetItem } from "@/lib/utils/safe-storage";

export const SAVER_KEY = "hd-screensaver";
export const SAVER_EVENT = "hd-screensaver-change";
export const SAVER_WAITS = [1, 2, 3, 5, 10, 15] as const;

export interface SaverPrefs {
  on: boolean;
  /** Minutes without input before it starts. */
  wait: number;
}

export const SAVER_DEFAULT: SaverPrefs = { on: false, wait: 3 };

export function readSaver(): SaverPrefs {
  try {
    const raw = safeGetItem("local", SAVER_KEY);
    if (!raw) return SAVER_DEFAULT;
    const v = JSON.parse(raw) as Partial<SaverPrefs>;
    const wait = SAVER_WAITS.includes(v.wait as (typeof SAVER_WAITS)[number]) ? (v.wait as number) : SAVER_DEFAULT.wait;
    return { on: v.on === true, wait };
  } catch {
    return SAVER_DEFAULT;
  }
}

export function writeSaver(p: SaverPrefs): void {
  safeSetItem("local", SAVER_KEY, JSON.stringify({ on: p.on, wait: p.wait }));
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SAVER_EVENT));
}
