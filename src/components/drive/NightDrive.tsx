"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createNightDrive, type NightDrive as Engine } from "@/lib/drive/engine";
import { sightingAt, sawLine, type OnAirAt } from "@/lib/drive/sightings";
import { locate } from "@/lib/live/schedule";
import { LIGHT_OFF_LINES, LIGHT_ON_LINES, drivePath, nightHeadline, pickLine } from "@/lib/drive/share";
import { daylight, localClock, longitudeFromOffset, standardOffset } from "@/lib/drive/sun";
import { useCommunityNow } from "@/hooks/useCommunityNow";
import { usePlayerStore } from "@/stores/player-store";
import { useLiveStore } from "@/stores/live-store";
import { tuneIn, warmLiveStation } from "@/audio/live-controller";
import { setEngineVolume } from "@/audio/engine";
import { uiSoundsSupported } from "@/audio/ui-sounds";
import { episodeTitle } from "@/lib/library/display-title";
import { safeGetItem, safeSetItem } from "@/lib/utils/safe-storage";
import { toast } from "@/stores/toast-store";
import { cn } from "@/lib/utils/cn";

/**
 * Night Drive (docs/night-drive.md): the lead's mockup engine
 * (src/lib/drive/engine.js) on the real road. Every porch light is a person
 * on the site right now (brighter while they play a show), your brights go
 * to every other driver and theirs come to you, the sightings happen at the
 * same second for everyone, and "I saw it" counts the real people who pressed
 * it. The radio at OPEN LINE is the show you are playing: the dial only turns
 * the player's volume down and back up, it never touches the playback.
 *
 * `page`: /drive, Turn the key. `saver`: the screen saver, already driving,
 * silent, gone at the first input. `preview`: Display Properties' monitor.
 */

export type DriveMode = "page" | "saver" | "preview";

/** The porch lights: everyone on the site now but you. */
export function othersOnline(online: number): number {
  return Math.max(0, Math.round(online) - 1);
}

/** The mockup's test switches, minus pretend lights: on the site every light is a person. */
export function siteQuery(search: string): string {
  const q = new URLSearchParams(search);
  q.delete("n");
  return q.toString();
}

/** The caption as the car starts, true to the count. */
export function startLine(n: number): string {
  if (n <= 0) return "Nobody else on the road. Just the voice.";
  if (n === 1) return "One porch light on tonight. Somebody out there is listening.";
  return `${n} porch lights on tonight. Every one is somebody listening.`;
}

const DRIVER_KEY = "hd-drive-id";
const POLL_MS = 4_000;

function driverId(): string {
  const had = safeGetItem("session", DRIVER_KEY);
  if (had && /^[A-Za-z0-9_-]{16,64}$/.test(had)) return had;
  const id = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => (b % 36).toString(36)).join("");
  safeSetItem("session", DRIVER_KEY, id);
  return id;
}

function firstNight(): boolean {
  try {
    const raw = safeGetItem("local", "nd1");
    return !raw || !(JSON.parse(raw) as { v?: number }).v;
  } catch {
    return true;
  }
}

export interface NightDriveProps {
  mode: DriveMode;
  /** A shared night's road (its seed), so the friend drives the same one. */
  road?: number;
  /** For the screen saver: called at the first input. */
  onExit?: () => void;
  /** A shared night's dare, over the key until it turns. */
  dare?: { headline: string; sub: string } | null;
  className?: string;
}

export function NightDrive({ mode, road, onExit, dare, className }: NightDriveProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const [card, setCard] = useState<{ url: string; blob: Blob; path: string; text: string } | null>(null);
  const [run, setRun] = useState(0);
  const now = useCommunityNow();

  // The radio: what is playing is the show on OPEN LINE.
  const showTitleRef = useRef<string | null>(null);
  const playing = usePlayerStore((s) => s.playing);
  const episode = usePlayerStore((s) => s.currentEpisode);
  const tuned = useLiveStore((s) => s.tuned);
  const slot = useLiveStore((s) => s.current);
  useEffect(() => {
    showTitleRef.current = playing ? (tuned && slot ? slot.title : episode ? episodeTitle(episode) : null) : null;
  }, [playing, episode, tuned, slot]);

  const ducked = useRef<number | null>(null);
  const restoreVolume = useCallback(() => {
    if (ducked.current === null) return;
    ducked.current = null;
    setEngineVolume(usePlayerStore.getState().volume);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (mode !== "preview") void warmLiveStation();
    const lon = longitudeFromOffset(standardOffset());
    const serverNow = () => Date.now() + (useLiveStore.getState().clockOffsetMs ?? 0);
    const sound = mode === "page" && uiSoundsSupported();
    // The station's show at an instant: the same for every driver, whatever each one plays.
    const stationAt: OnAirAt = (at) => {
      const g = useLiveStore.getState().schedule?.guide;
      if (!g?.length) return null;
      const on = locate(g, at, g[g.length - 1].end);
      return "slot" in on && on.slot ? { title: on.slot.title, guest: on.slot.guestName } : null;
    };
    let lineN = Math.floor(Math.random() * 10);
    const d = mode === "preview" ? null : driverId();
    // No 2D canvas (an old browser, a test's DOM): no drive, nothing broken.
    const probe = root.querySelector("canvas");
    if (!probe || !probe.getContext("2d")) return;
    const eng = createNightDrive(root, {
      fast: mode === "page" && firstNight(),
      seed: road,
      autostart: mode !== "page",
      // Real lights only: the people here besides you (you are in the car). Never ?n=.
      lights: othersOnline(now.online),
      query: typeof window !== "undefined" && mode === "page" ? siteQuery(window.location.search) : "",
      nyeMinutes: () => {
        const c = new Date();
        return c.getHours() * 60 + c.getMinutes();
      },
      daylight: () => daylight(Date.now(), lon),
      clockLabel: () => localClock(Date.now()).label,
      sighting: () => {
        const s = sightingAt(serverNow(), stationAt);
        return s ? { key: s.key, kind: s.kind, elapsed: (serverNow() - s.at) / 1000, onAir: s.onAir } : null;
      },
      soundAllowed: () => sound,
      showTitle: () => showTitleRef.current,
      onDial: (lock, isShow) => {
        // Only where the drive has its own sound (never iOS, never the saver): off the
        // show's station the show goes quiet under the other three, and comes back.
        if (!sound || !usePlayerStore.getState().playing) return restoreVolume();
        const k = isShow ? Math.max(0, Math.min(1, lock * 1.1)) : 0;
        if (ducked.current !== null && Math.abs(ducked.current - k) < 0.03) return;
        if (k >= 0.97) return restoreVolume();
        ducked.current = k;
        setEngineVolume(usePlayerStore.getState().volume * k);
      },
      onStart: () => {
        // Turn the key: with nothing on, the radio comes on with the station (inside the tap).
        if (!usePlayerStore.getState().playing) tuneIn();
      },
      onFlash: () => {
        if (!d) return;
        void fetch("/api/drive", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ d, action: "flash" }),
        }).catch(() => {});
      },
      onSaw: async (key) => {
        if (!d) return 0;
        const r = await fetch("/api/drive", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ d, action: "saw", key }),
        });
        if (!r.ok) return 0;
        // Others keep pressing for a few seconds: wait for them, then ask again.
        await new Promise((res) => setTimeout(res, 3500));
        const p = await fetch(`/api/drive?d=${d}&since=${Date.now()}&saw=${encodeURIComponent(key)}`).then((x) => x.json()).catch(() => null);
        return typeof p?.saw === "number" ? p.saw : ((await r.json()) as { others?: number }).others ?? 0;
      },
      startLine,
      sawLine,
      lightOn: () => pickLine(LIGHT_ON_LINES, lineN++),
      lightOff: () => pickLine(LIGHT_OFF_LINES, lineN++),
      cardTag: "Every light is somebody listening.",
      onCard: (canvas, info) => {
        const c = localClock(Date.now());
        const path = drivePath({
          lights: info.lights,
          hour: c.hour,
          minute: c.minute,
          miles: info.miles,
          night: Math.max(1, Number(JSON.parse(safeGetItem("local", "nd1") ?? "{}").v ?? 1)),
          road: road ?? Math.floor(Date.now() / 864e5),
        });
        canvas.toBlob((blob) => {
          if (!blob) return;
          setCard({ url: URL.createObjectURL(blob), blob, path, text: nightHeadline({ lights: info.lights, hour: c.hour, minute: c.minute }) });
        }, "image/png");
      },
      onCardClose: () => setCard(null),
      onRestart: () => setRun((n) => n + 1),
    });
    engineRef.current = eng;
    if (mode === "page") root.focus({ preventScroll: true });

    // Other drivers: how many, and their brights.
    let since = Date.now();
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const poll = async () => {
      if (stopped || !d) return;
      if (document.visibilityState === "visible") {
        try {
          const r = await fetch(`/api/drive?d=${d}&since=${since}`, { cache: "no-store" });
          if (r.ok) {
            const p = (await r.json()) as { drivers: number; flashes: number[]; now: number };
            eng.setDrivers(p.drivers);
            if (p.flashes.length) {
              since = Math.max(since, ...p.flashes);
              // Several at once read as one pair of headlights, not a strobe.
              eng.remoteFlash();
            }
          }
        } catch {
          // The road is quiet when the server is unreachable.
        }
      }
      timer = setTimeout(poll, POLL_MS);
    };
    void poll();

    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      eng.destroy();
      engineRef.current = null;
      restoreVolume();
    };
    // The engine is made once per run; presence reaches it below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, road, run, restoreVolume]);

  // Presence: one porch light per other person here, brighter while they play.
  useEffect(() => {
    if (now.loading) return;
    const mine = usePlayerStore.getState().playing ? 1 : 0;
    engineRef.current?.setPeople(othersOnline(now.online), Math.max(0, now.listening - mine));
  }, [now.online, now.listening, now.loading, playing]);

  // The screen saver: the first real input goes back to the desk.
  useEffect(() => {
    if (mode !== "saver" || !onExit) return;
    const t0 = performance.now();
    let x0: number | null = null;
    let y0 = 0;
    const exit = () => {
      if (performance.now() - t0 > 600) onExit();
    };
    const move = (e: PointerEvent) => {
      if (x0 === null) {
        x0 = e.clientX;
        y0 = e.clientY;
        return;
      }
      if (Math.hypot(e.clientX - x0, e.clientY - y0) > 8) exit();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerdown", exit);
    window.addEventListener("keydown", exit);
    window.addEventListener("wheel", exit, { passive: true });
    window.addEventListener("touchstart", exit, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", exit);
      window.removeEventListener("keydown", exit);
      window.removeEventListener("wheel", exit);
      window.removeEventListener("touchstart", exit);
    };
  }, [mode, onExit]);

  useEffect(() => () => {
    if (card) URL.revokeObjectURL(card.url);
  }, [card]);

  const share = async () => {
    if (!card) return;
    const url = new URL(card.path, window.location.origin).toString();
    const file = new File([card.blob], "night-drive.png", { type: "image/png" });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    try {
      if (nav.share && nav.canShare?.({ files: [file] })) {
        await nav.share({ files: [file], text: `${card.text} ${url}` });
        return;
      }
      if (nav.share) {
        await nav.share({ text: card.text, url });
        return;
      }
    } catch {
      // Cancelled: nothing to say.
      return;
    }
    const a = document.createElement("a");
    a.href = card.url;
    a.download = "night-drive.png";
    a.click();
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Postcard saved. The link to your road is copied.");
    } catch {
      toast.info(`Postcard saved. Your road: ${url}`);
    }
  };

  return (
    <div
      ref={rootRef}
      key={run}
      tabIndex={mode === "page" ? 0 : -1}
      className={cn("hd-drive", mode === "saver" && "hd-drive-saver", mode === "preview" && "hd-drive-preview", className)}
      data-testid={`night-drive-${mode}`}
      role={mode === "page" ? "application" : undefined}
      aria-label={mode === "page" ? "Night Drive. Space turns the key and flashes your brights, comma and period turn the dial." : undefined}
      aria-hidden={mode === "preview" ? true : undefined}
    >
      <canvas data-nd="v" className="hd-drive-canvas" aria-hidden="true" />
      <p data-nd="cap" className="hd-drive-cap" aria-live="polite" data-testid="drive-caption" />
      <button type="button" data-nd="saw" className="hd-drive-saw" tabIndex={-1} data-testid="drive-saw">
        I saw it
      </button>
      {dare && (
        <div className="hd-drive-dare" data-testid="drive-dare">
          <p className="hd-drive-dare-head">{dare.headline}</p>
          <p className="hd-drive-dare-sub">{dare.sub}</p>
        </div>
      )}
      <button type="button" data-nd="go" className="hd-drive-key" data-testid="drive-key">
        Turn the key
      </button>
      <div data-nd="dash" className="hd-drive-dash">
        <div className="hd-drive-top">
          <button type="button" data-nd="br" className="hd-drive-pill" data-testid="drive-brights">
            Brights
          </button>
          <button type="button" data-nd="pull" className="hd-drive-pill" data-testid="drive-pull">
            Pull over
          </button>
        </div>
        <div className="hd-drive-gauge">
          <span data-nd="ck" className="hd-drive-seg" data-testid="drive-clock" />
          <span>
            <span data-nd="lg">0</span> seen
          </span>
        </div>
        <div className="hd-drive-radio">
          <button type="button" data-nd="dn" className="hd-drive-knob" aria-label="Tune down">
            ◂
          </button>
          <span data-nd="kh" className="hd-drive-am" aria-label="AM dial" data-testid="drive-dial" />
          <button type="button" data-nd="up" className="hd-drive-knob" aria-label="Tune up">
            ▸
          </button>
          <span data-nd="st" className="hd-drive-station" data-testid="drive-station" />
        </div>
        <div className="hd-drive-gauge">
          <span data-nd="mi" className="hd-drive-seg" data-testid="drive-miles" />
          <span>miles</span>
        </div>
      </div>
      {card && (
        <div className="hd-drive-card" data-testid="drive-card">
          {/* A blob URL of the postcard the engine just drew; next/image is off in this app. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={card.url} alt={card.text} width={1080} height={1350} />
          <div className="hd-drive-card-row">
            <button type="button" className="hd-drive-pill" onClick={share} data-testid="drive-share">
              Send this night
            </button>
            <button type="button" className="hd-drive-pill" onClick={() => engineRef.current?.pull()} data-testid="drive-keep">
              Keep driving
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
