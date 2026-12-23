"use client";

import { openFeedback } from "@/components/desktop/FeedbackDialog";
import { openSync } from "@/components/desktop/SyncDialog";
import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils/cn";
import { lockScroll, unlockScroll } from "@/lib/utils/scroll-lock";
import { useOpenLibraryIntent } from "@/hooks/useOpenLibraryIntent";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { presenceAttrs, type LivePresence } from "@/services/stats/now-feed";
import { DIAL_LABEL } from "@/lib/look/nav";
import { WHATS_NEW_PATH } from "@/lib/whats-new/entries";
import { useLogNews } from "@/lib/whats-new/seen";
import { LogDot } from "@/components/whats-new/LogDot";
import { REQUEST_LINE_LABEL, REQUEST_LINE_PATH } from "@/lib/live/request-line";
import { useUiSounds } from "@/hooks/useUiSounds";
import { SavedAudioSetting } from "@/components/settings/SavedAudioSetting";
import { programItems, type StartItem } from "@/components/looks/win98/start-menu";
import { useRecentEntries, useTonightEntries } from "@/components/looks/win98/start-programs-data";
import { tuneIn } from "@/audio/live-controller";

/** A row the shell adds to the sheet (Win98's Run..., Help, Shut Down...). */
export interface SheetExtra {
  id: string;
  label: string;
  icon: string;
  onSelect: () => void;
}

interface MobileMenuSheetProps {
  open: boolean;
  onClose: () => void;
  isAdmin: boolean;
  onAbout: () => void;
  startupSoundOn?: boolean;
  onToggleStartupSound?: () => void;
  textScale?: "1" | "1.15" | "1.3";
  onCycleTextScale?: () => void;
  /** Live presence. The desktop status bar carries this; mobile has none. */
  presence?: LivePresence;
  /** The desktop File menu's Export / Import My Data (HD-010). */
  onExportData?: () => void;
  onImportData?: () => void;
  /** The Display setting (docs/looks.md); `lookLabel` is the look on screen. */
  onDisplay?: () => void;
  lookLabel?: string;
  /** Rows under Programs that only one look has (Win98's Start menu's own). */
  extras?: readonly SheetExtra[];
}

const TEXT_SCALE_LABELS: Record<string, string> = { "1": "Normal", "1.15": "Large", "1.3": "Extra Large" };

export function MobileMenuSheet({ open, onClose, isAdmin, onAbout, startupSoundOn, onToggleStartupSound, textScale, onCycleTextScale, presence, onExportData, onImportData, onDisplay, lookLabel, extras }: MobileMenuSheetProps) {
  const uiSounds = useUiSounds();
  // Programs (2026-12-21): what Win98's Start menu reached and a phone no
  // longer has a Start menu for (one phone structure for both looks).
  // Tonight's Shows, Recent Shows, Guests and By Year each open a full-width
  // panel over the sheet, never a flyout off its edge.
  const tonight = useTonightEntries();
  const recent = useRecentEntries(open);
  const programs = programItems({ tonight, recent });
  const [panel, setPanel] = useState<string | null>(null);
  const router = useRouter();
  const logNews = useLogNews();
  // Shuffle and sort are URL intents: this sheet opens on every route (HD-013).
  const openLibrary = useOpenLibraryIntent();
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);

  const hide = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    setTimeout(() => {
      setClosing(false);
      onClose();
    }, 250);
  }, [onClose]);

  // Reset closing guard when sheet opens
  useEffect(() => {
    if (open) {
      closingRef.current = false;
      setClosing(false); // eslint-disable-line react-hooks/set-state-in-effect -- reset derived state on prop change
      setPanel(null);
    }
  }, [open]);

  const pickProgram = (item: StartItem) => {
    const a = item.action;
    if (a.kind === "route") router.push(a.href);
    else if (a.kind === "tune") tuneIn();
    hide();
  };
  const openPanel = programs.find((p) => p.id === panel);

  // Lock body scroll while sheet is open
  useEffect(() => {
    if (!open) return;
    lockScroll();
    return () => unlockScroll();
  }, [open]);

  // Focus in on open, Tab wraps, Escape closes, focus back on close — the
  // shared modal trap (HD-022). Escape used to be a window listener that did
  // not stop the event, so the page behind handled the same keystroke.
  const { ref: sheetRef, onKeyDown: handleKeyDown } = useFocusTrap({
    active: open,
    onEscape: () => (panel ? setPanel(null) : hide()),
  });

  if (!open) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className={cn(
          "fixed inset-0 z-[100] glass-backdrop",
          closing ? "animate-glass-backdrop-out" : "animate-glass-backdrop",
        )}
        aria-hidden="true"
        onClick={hide}
      />
      {/* Sheet */}
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        className={cn(
          "fixed bottom-0 inset-x-0 z-[101] glass-heavy rounded-t-2xl overflow-hidden pb-[var(--safe-bottom)] pl-[var(--safe-left)] pr-[var(--safe-right)]",
          closing ? "animate-glass-sheet-out" : "animate-glass-sheet",
        )}
      >
        {/* Grab handle, and a Close a listener can see (2026-12-22: the
            handle alone did not say how to leave), as on the Phone Lines sheet. */}
        <div className="relative flex justify-center items-center pt-1 min-h-touch">
          <div className="w-10 h-[4px] rounded-full bg-white/12" />
          <button
            type="button"
            onClick={hide}
            className="absolute right-1 top-0 min-h-touch min-w-touch px-3 flex items-center justify-center text-hd-body text-bevel-dark active:text-desktop-gray cursor-pointer"
            aria-label="Close menu"
            data-testid="menu-close"
          >
            Close
          </button>
        </div>
        <div className="flex flex-col max-h-[60dvh] overflow-y-auto overscroll-contain px-1">
          {/* Live presence. The desktop status bar shows this permanently;
              mobile has no status bar, so it surfaces here and taps through to
              the same traffic history. */}
          {presence && presence.online > 0 && (
            <>
              <button
                onClick={() => {
                  router.push("/stats#on-air");
                  hide();
                }}
                className="w-full text-left px-4 py-3 text-hd-14 min-h-[48px] cursor-pointer active:bg-white/[0.06] transition-colors-fast flex items-center gap-3 rounded-lg"
                {...presenceAttrs("mobile-sheet", presence)}
              >
                <span className="w-[24px] flex items-center justify-center">
                  <span className="w-[8px] h-[8px] rounded-full bg-static-green animate-on-air" />
                </span>
                <span className="text-static-green">
                  {presence.online} online
                  {presence.listening > 0 && (
                    <span className="text-desert-amber/85"> · {presence.listening} listening</span>
                  )}
                </span>
              </button>
              <div className="h-[1px] bg-white/[0.06] mx-3 my-2" />
            </>
          )}

          {/* Quick actions group */}
          <div className="px-3 pb-1">
            <span className="text-hd-11 text-bevel-dark/85 uppercase tracking-wider font-sans">Quick Actions</span>
          </div>
          <button
            onClick={() => {
              openLibrary({ shuffle: "all" });
              hide();
            }}
            className="w-full text-left px-4 py-3 text-hd-14 min-h-[48px] text-desert-amber cursor-pointer active:bg-white/[0.06] transition-colors-fast flex items-center gap-3 rounded-lg"
          >
            <span className="w-[24px] text-center text-hd-16">{"\u21C6"}</span>
            <span>Surprise Me: Shuffle All</span>
          </button>
          {/* Tonight's 10 PM pick (docs/request-line.md): at the top, where a
              phone sees it without scrolling the sheet. */}
          <button
            onClick={() => {
              router.push(REQUEST_LINE_PATH);
              hide();
            }}
            data-testid="more-request-line"
            className="w-full text-left px-4 py-3 text-hd-14 min-h-[48px] text-desert-amber cursor-pointer active:bg-white/[0.06] transition-colors-fast flex items-center gap-3 rounded-lg"
          >
            <span className="w-[24px] text-center text-hd-14 text-desert-amber/85" aria-hidden="true">{"\u2605"}</span>
            <span>{REQUEST_LINE_LABEL}</span>
          </button>

          {/* No Sort group here (2026-12-22): the Library's own sort menu
              is the one sort control, on every screen size. */}

          {/* Navigation group */}
          <div className="h-[1px] bg-white/[0.06] mx-3 my-2" />
          <div className="px-3 pb-1">
            <span className="text-hd-11 text-bevel-dark/85 uppercase tracking-wider font-sans">Navigate</span>
          </div>
          <button
            onClick={() => {
              openLibrary({ view: "dial" });
              hide();
            }}
            className="w-full text-left px-4 py-3 text-hd-14 min-h-[48px] text-desktop-gray cursor-pointer active:bg-white/[0.06] transition-colors-fast flex items-center gap-3 rounded-lg"
          >
            <span className="w-[24px] text-center text-hd-14 text-bevel-dark/85">{"\u25CE"}</span>
            <span>{DIAL_LABEL}</span>
          </button>
          <button
            onClick={() => {
              router.push("/stats");
              hide();
            }}
            className="w-full text-left px-4 py-3 text-hd-14 min-h-[48px] text-desktop-gray cursor-pointer active:bg-white/[0.06] transition-colors-fast flex items-center gap-3 rounded-lg"
          >
            <span className="w-[24px] text-center text-hd-14 text-bevel-dark/85">{"\u25A5"}</span>
            <span>Statistics</span>
          </button>

          {/* Programs: Start's folders, each a panel that slides in. */}
          <div className="h-[1px] bg-white/[0.06] mx-3 my-2" />
          <div className="px-3 pb-1">
            <span className="text-hd-11 text-bevel-dark/85 uppercase tracking-wider font-sans">Programs</span>
          </div>
          {programs.map((p) => (
            <button
              key={p.id}
              type="button"
              data-more-fold={p.id}
              aria-haspopup="true"
              aria-expanded={panel === p.id}
              onClick={() => setPanel(p.id)}
              className="w-full text-left px-4 py-3 text-hd-14 min-h-[48px] text-desktop-gray cursor-pointer active:bg-white/[0.06] transition-colors-fast flex items-center justify-between gap-3 rounded-lg"
            >
              <span>{p.label}</span>
              <span className="text-hd-14 text-bevel-dark" aria-hidden="true">{"\u203A"}</span>
            </button>
          ))}
          {extras?.map((x) => (
            <button
              key={x.id}
              type="button"
              data-testid={`more-${x.id}`}
              onClick={() => {
                x.onSelect();
                hide();
              }}
              className="w-full text-left px-4 py-3 text-hd-14 min-h-[48px] text-desktop-gray cursor-pointer active:bg-white/[0.06] transition-colors-fast flex items-center gap-3 rounded-lg"
            >
              <span className="w-[24px] text-center text-hd-14 text-bevel-dark/85" aria-hidden="true">{x.icon}</span>
              <span>{x.label}</span>
            </button>
          ))}

          {/* Admin-only pages */}
          {isAdmin && (
            <>
              <button
                onClick={() => {
                  router.push("/scanner");
                  hide();
                }}
                className="w-full text-left px-4 py-3 text-hd-14 min-h-[48px] text-desktop-gray cursor-pointer active:bg-white/[0.06] transition-colors-fast flex items-center gap-3 rounded-lg"
              >
                <span className="w-[24px] text-center text-hd-14 text-desert-amber/85">{"\u2699\uFE0E"}</span>
                <span>Scanner</span>
              </button>
              <button
                onClick={() => {
                  router.push("/search");
                  hide();
                }}
                className="w-full text-left px-4 py-3 text-hd-14 min-h-[48px] text-desktop-gray cursor-pointer active:bg-white/[0.06] transition-colors-fast flex items-center gap-3 rounded-lg"
              >
                <span className="w-[24px] text-center text-hd-14 text-desert-amber/85">{"\u2299"}</span>
                <span>Archive Search</span>
              </button>
            </>
          )}

          {/* Your data. Everything a listener owns is in this browser only —
              a phone is where storage is most likely to be evicted, so the
              copy they can keep belongs here as much as on desktop. */}
          {(onExportData || onImportData) && (
            <>
              <div className="h-[1px] bg-white/[0.06] mx-3 my-2" />
              <div className="px-3 pb-1">
                <span className="text-hd-11 text-bevel-dark/85 uppercase tracking-wider font-sans">Your Data</span>
              </div>
              <button
                onClick={() => {
                  openSync();
                  hide();
                }}
                data-testid="more-sync"
                className="w-full text-left px-4 py-3 text-hd-14 min-h-[48px] text-desktop-gray cursor-pointer active:bg-white/[0.06] transition-colors-fast flex items-center gap-3 rounded-lg"
              >
                <span className="w-[24px] text-center text-hd-14 text-bevel-dark/85" aria-hidden="true">{"\u21C4"}</span>
                <span>Sync with Another Device</span>
              </button>
              {onExportData && (
                <button
                  onClick={() => {
                    onExportData();
                    hide();
                  }}
                  className="w-full text-left px-4 py-3 text-hd-14 min-h-[48px] text-desktop-gray cursor-pointer active:bg-white/[0.06] transition-colors-fast flex items-center gap-3 rounded-lg"
                >
                  <span className="w-[24px] text-center text-hd-14 text-bevel-dark/85">{"\u2193"}</span>
                  <span>Export My Data</span>
                </button>
              )}
              {onImportData && (
                <button
                  onClick={() => {
                    // The file picker opens inside this tap; see useUserDataTransfer.
                    onImportData();
                    hide();
                  }}
                  className="w-full text-left px-4 py-3 text-hd-14 min-h-[48px] text-desktop-gray cursor-pointer active:bg-white/[0.06] transition-colors-fast flex items-center gap-3 rounded-lg"
                >
                  <span className="w-[24px] text-center text-hd-14 text-bevel-dark/85">{"\u2191"}</span>
                  <span>Import My Data</span>
                </button>
              )}
            </>
          )}

          {/* Settings group */}
          <div className="h-[1px] bg-white/[0.06] mx-3 my-2" />
          <div className="px-3 pb-1">
            <span className="text-hd-11 text-bevel-dark/85 uppercase tracking-wider font-sans">Settings</span>
          </div>
          <p className="px-4 pb-1 text-hd-caption text-bevel-dark" data-testid="more-settings-whats-new">
            What changed lately is in the{" "}
            <a
              href={WHATS_NEW_PATH}
              onClick={(e) => {
                e.preventDefault();
                router.push(WHATS_NEW_PATH);
                hide();
              }}
              className="text-signal-blue underline hd-hit-inline"
            >
              Station Log
            </a>
            .
          </p>
          {onDisplay && (
            <button
              onClick={() => {
                // The chooser is the shell's; the sheet gets out of its way.
                onDisplay();
                hide();
              }}
              data-testid="more-display"
              className="w-full text-left px-4 py-3 text-hd-14 min-h-[48px] text-desktop-gray cursor-pointer active:bg-white/[0.06] transition-colors-fast flex items-center justify-between rounded-lg"
            >
              <div className="flex items-center gap-3">
                <span className="w-[24px] text-center text-hd-14 text-bevel-dark/85" aria-hidden="true">{"\u25D0"}</span>
                <span>Display</span>
              </div>
              {lookLabel && <span className="text-hd-13 text-desert-amber">{lookLabel}</span>}
            </button>
          )}

          {uiSounds.supported && (
            <button
              onClick={uiSounds.toggle}
              aria-pressed={uiSounds.on}
              data-testid="more-sounds"
              className="w-full text-left px-4 py-3 text-hd-14 min-h-[48px] text-desktop-gray cursor-pointer active:bg-white/[0.06] transition-colors-fast flex items-center justify-between rounded-lg"
            >
              <div className="flex items-center gap-3">
                <span className="w-[24px] text-center text-hd-14 text-bevel-dark/85" aria-hidden="true">{"\u266A"}</span>
                <span>Sounds</span>
              </div>
              <span className={cn("text-hd-13", uiSounds.on ? "text-desert-amber" : "text-bevel-dark/85")}>{uiSounds.on ? "On" : "Off"}</span>
            </button>
          )}

          <SavedAudioSetting variant="sheet" />

          {onToggleStartupSound && (
            <button
              onClick={() => {
                onToggleStartupSound();
                hide();
              }}
              aria-pressed={startupSoundOn ?? false}
              className="w-full text-left px-4 py-3 text-hd-14 min-h-[48px] text-desktop-gray cursor-pointer active:bg-white/[0.06] transition-colors-fast flex items-center justify-between rounded-lg"
            >
              <div className="flex items-center gap-3">
                <span className="w-[24px] text-center text-hd-14 text-bevel-dark/85">{"\u266B"}</span>
                <span>Startup Sound</span>
              </div>
              <span className={cn(
                "text-hd-13",
                startupSoundOn ? "text-desert-amber" : "text-bevel-dark/85",
              )}>
                {startupSoundOn ? "On" : "Off"}
              </span>
            </button>
          )}

          {onCycleTextScale && (
            <button
              onClick={() => {
                onCycleTextScale();
                // Don't hide — let user see the change immediately
              }}
              className="w-full text-left px-4 py-3 text-hd-14 min-h-[48px] text-desktop-gray cursor-pointer active:bg-white/[0.06] transition-colors-fast flex items-center justify-between rounded-lg"
            >
              <div className="flex items-center gap-3">
                <span className="w-[24px] text-center text-hd-14 text-bevel-dark/85">Aa</span>
                <span>Text Size</span>
              </div>
              <span className="text-hd-13 text-desert-amber">
                {TEXT_SCALE_LABELS[textScale ?? "1"]}
              </span>
            </button>
          )}

          <button
            onClick={() => {
              router.push(WHATS_NEW_PATH);
              hide();
            }}
            data-testid="more-whats-new"
            className="w-full text-left px-4 py-3 text-hd-14 min-h-[48px] text-desktop-gray cursor-pointer active:bg-white/[0.06] transition-colors-fast flex items-center gap-3 rounded-lg"
          >
            <span className="w-[24px] text-center text-hd-14 text-bevel-dark/85" aria-hidden="true">{"\u2605"}</span>
            <span>
              What&apos;s New
              {logNews && <LogDot />}
            </span>
          </button>

          <button
            onClick={() => {
              openFeedback();
              hide();
            }}
            data-testid="more-feedback"
            className="w-full text-left px-4 py-3 text-hd-14 min-h-[48px] text-desktop-gray cursor-pointer active:bg-white/[0.06] transition-colors-fast flex items-center gap-3 rounded-lg"
          >
            <span className="w-[24px] text-center text-hd-14 text-bevel-dark/85">{"\u270E"}</span>
            <span>Send feedback</span>
          </button>

          <button
            onClick={() => {
              onAbout();
              hide();
            }}
            className="w-full text-left px-4 py-3 text-hd-14 min-h-[48px] text-desktop-gray cursor-pointer active:bg-white/[0.06] transition-colors-fast flex items-center gap-3 rounded-lg"
          >
            <span className="w-[24px] text-center text-hd-14 text-bevel-dark/85">{"\u2139\uFE0E"}</span>
            <span>About High Desert</span>
          </button>

          {/* Cancel */}
          <div className="h-[1px] bg-white/[0.06] mx-3 my-2" />
          <button
            onClick={hide}
            className="w-full text-center px-4 py-3 text-hd-14 min-h-[48px] text-bevel-dark/85 cursor-pointer active:bg-white/[0.04] rounded-lg mb-1"
          >
            Cancel
          </button>
        </div>
        {openPanel && openPanel.action.kind === "submenu" && (
          <div
            role="group"
            aria-label={openPanel.label}
            data-more-panel={openPanel.id}
            className="hd-more-panel absolute inset-0 z-10 flex flex-col glass-heavy pb-[var(--safe-bottom)] pl-[var(--safe-left)] pr-[var(--safe-right)]"
          >
            <div className="flex items-center gap-2 px-2 pt-2 pb-1 flex-shrink-0">
              <button
                type="button"
                onClick={() => setPanel(null)}
                className="min-h-touch min-w-touch px-2 flex items-center gap-1 text-hd-14 text-desert-amber cursor-pointer"
              >
                <span aria-hidden="true">{"\u2039"}</span>
                Back
              </button>
              <span className="text-hd-14 font-bold text-desktop-gray min-w-0 break-words">{openPanel.label}</span>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-1 pb-2">
              {openPanel.action.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => pickProgram(item)}
                  className="w-full text-left px-4 py-3 text-hd-14 min-h-[48px] text-desktop-gray cursor-pointer active:bg-white/[0.06] transition-colors-fast flex items-center gap-3 rounded-lg break-words"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
