"use client";

import { FeedbackHost } from "./FeedbackDialog";
import { SyncHost } from "./SyncDialog";
import { cn } from "@/lib/utils/cn";
import dynamic from "next/dynamic";
import { MenuBar } from "@/components/win98";
import { ContextMenu } from "@/components/win98/ContextMenu";
import { Toaster } from "@/components/ui/Toaster";
import { PageTransition } from "@/components/PageTransition";
import { Starfield } from "./Starfield";
import { SeasonSky } from "./SeasonSky";
import { StatusBar } from "./StatusBar";
import { AdminPromptDialog } from "./AdminPromptDialog";
import type { EasterEgg } from "./EasterEggOverlays";

/*
 * Modals, the command palette and the easter eggs are pulled out of the shell
 * chunk. They were all statically imported, so ~1,200 lines a visitor may never
 * open — including 401 lines of easter-egg content reachable only by secret
 * input — had to download and parse before the library could render.
 *
 * ssr:false throughout: every one is gated on client state, so there is nothing
 * to server-render, and no loading fallback because each is invisible until
 * some interaction opens it.
 */
const AboutDialog = dynamic(
  () => import("./AboutDialog").then((m) => m.AboutDialog),
  { ssr: false },
);
const ShortcutsDialog = dynamic(
  () => import("./ShortcutsDialog").then((m) => m.ShortcutsDialog),
  { ssr: false },
);
const ClearLibraryDialog = dynamic(
  () => import("./ClearLibraryDialog").then((m) => m.ClearLibraryDialog),
  { ssr: false },
);
const ClearCacheDialog = dynamic(
  () => import("./ClearCacheDialog").then((m) => m.ClearCacheDialog),
  { ssr: false },
);
const ImportDataDialog = dynamic(
  () => import("./ImportDataDialog").then((m) => m.ImportDataDialog),
  { ssr: false },
);
const CommandPalette = dynamic(
  () => import("@/components/CommandPalette").then((m) => m.CommandPalette),
  { ssr: false },
);
// The Display setting, one per look (docs/looks.md). Opened from Start >
// Settings > Display, View > Display... or More > Display.
const DisplayProperties = dynamic(
  () => import("@/components/looks/win98/DisplayProperties").then((m) => m.DisplayProperties),
  { ssr: false },
);
const NightDisplay = dynamic(
  () => import("@/components/looks/NightDisplay").then((m) => m.NightDisplay),
  { ssr: false },
);
const EasterEggOverlays = dynamic(
  () => import("./EasterEggOverlays").then((m) => m.EasterEggOverlays),
  { ssr: false },
);
import { useKonamiCode } from "@/hooks/useKonamiCode";
import { useTypedWord } from "@/hooks/useTypedWord";
import { HOLE_WORD } from "@/components/looks/win98/start-menu";
import { usePaletteShortcut } from "@/hooks/usePaletteShortcut";
import { useRouter } from "next/navigation";
import { useAppPathname } from "@/hooks/useAppPathname";
import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { usePlayerStore } from "@/stores/player-store";
import { useAdminStore } from "@/stores/admin-store";
import { toast } from "@/stores/toast-store";
import { db, getPreference, setPreference } from "@/db";
import { MobileMenuSheet } from "@/components/mobile/MobileMenuSheet";
import { moreIntent, withoutMore } from "@/lib/look/more-intent";
import { OfflineIndicator } from "@/components/OfflineIndicator";
import { useLiveQuery } from "dexie-react-hooks";
import { usePresence } from "@/hooks/usePresence";
import { presenceAttrs } from "@/services/stats/now-feed";
import { useShellMenus } from "@/hooks/useShellMenus";
import { useTextScalePreference } from "@/hooks/useTextScalePreference";
import { useUserDataTransfer } from "@/hooks/useUserDataTransfer";
import { useHdEvent } from "@/lib/events";
import { useLook } from "@/hooks/useLook";
import { captureInstallPrompt, noteVisit, promptInstall, useDeferredInstall } from "@/services/install/install-prompt";

// Win98's taskbar (docs/looks.md), rendered by the server like the rest.
import { Taskbar as Win98Taskbar } from "@/components/looks/win98/Taskbar";
import { showsNavPath } from "@/lib/look/nav";
import { NightOffer } from "@/components/looks/win98/NightOffer";
import { Win98Icon, type Win98IconName } from "@/components/looks/win98/Win98Icon";
import { PhoneStartOverlays, usePhoneStart } from "@/components/looks/win98/PhoneStart";
import { LOOK_LABELS } from "@/lib/look/look";
import { PHONE_LINES_HREF } from "@/lib/live/phone-lines";

interface DesktopShellProps {
  children: ReactNode;
  player?: ReactNode;
  /** null while the library is still loading. */
  episodeCount?: number | null;
  /** The status bar count's read timed out (useTimedLiveQuery), and its Retry. */
  countTimedOut?: boolean;
  onRetryCount?: () => void;
  className?: string;
}

/**
 * The tabs. `phoneOnly`: the Phone Lines tab, in the place Radio had, on a
 * phone's tab bar only; a desktop has the lines beside the console. It goes
 * to /live?lines=1, which opens them (src/lib/live/phone-lines.ts).
 */
const NAV_ITEMS: readonly { label: string; path: string; nav: string; icon: Win98IconName; phoneOnly?: boolean }[] = [
  { label: "Library", path: "/library", nav: "library", icon: "library" },
  { label: "Live", path: "/live", nav: "live", icon: "live" },
  { label: "Phone Lines", path: PHONE_LINES_HREF, nav: "phone-lines", icon: "phone", phoneOnly: true },
  { label: "Scanner", path: "/scanner", nav: "scanner", icon: "scanner" },
  { label: "Search", path: "/search", nav: "search", icon: "search" },
  { label: "Stats", path: "/stats", nav: "stats", icon: "stats" },
];

export function DesktopShell({ children, player, episodeCount = 0, countTimedOut = false, onRetryCount, className }: DesktopShellProps) {
  const router = useRouter();
  const pathname = useAppPathname();
  const isAdmin = useAdminStore((s) => s.isAdmin);
  // The preview looks retire the Radio tab (src/lib/look/nav.ts).
  const look = useLook();
  const [aboutOpen, setAboutOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [clearCacheOpen, setClearCacheOpen] = useState(false);
  const [startupSoundOn, setStartupSoundOn] = useState(true);
  const { textScale, setTextScale, cycleTextScale } = useTextScalePreference();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  // The browser's install event, captured once and shared with the
  // install prompt (src/services/install/install-prompt.ts).
  const installPrompt = useDeferredInstall();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [displayOpen, setDisplayOpen] = useState(false);
  // Win98's Run..., Help and Shut Down... from a phone's More sheet.
  const phoneStart = usePhoneStart();
  const handleDisplay = useCallback(() => setDisplayOpen(true), []);
  // No timer-driven state in the shell. The clock and the caller rotation live in <StatusBar>.

  // Ctrl/Cmd+K lives here rather than inside CommandPalette, so the palette's
  // chunk is only fetched the first time someone actually opens it.
  usePaletteShortcut(() => setPaletteOpen((prev) => !prev));
  // Announces this tab and reports who else is here. The shell is mounted on
  // every route, so this is the one place the heartbeat needs to live.
  const presence = usePresence();

  // Easter eggs — local React state (no store needed)
  const [activeEgg, setActiveEgg] = useState<EasterEgg>(null);
  const [ghostToGhostMode, setGhostToGhostMode] = useState(false);
  const dismissEgg = useCallback(() => setActiveEgg(null), []);
  useKonamiCode(useCallback(() => setActiveEgg("konamiCode"), []));
  // Mel's Hole in Night: typed on a keyboard, never a gesture (it used to open
  // on scrolling the Library). Win98's Taskbar opens its own program.
  useTypedWord(HOLE_WORD, () => setActiveEgg("melsHole"), look === "night");

  // Easter egg: triple-click title → Kingdom of Nye intro
  const titleClickRef = useRef<{ count: number; timer: ReturnType<typeof setTimeout> | undefined }>({ count: 0, timer: undefined });
  const handleTitleClick = useCallback(() => {
    const r = titleClickRef.current;
    r.count++;
    clearTimeout(r.timer);
    if (r.count >= 3) {
      r.count = 0;
      setActiveEgg("kingdomOfNye");
    } else {
      r.timer = setTimeout(() => { r.count = 0; }, 500);
    }
  }, []);
  const navRef = useRef<HTMLElement>(null);
  const taskbarRef = useRef<HTMLElement>(null);
  const playerRef = useRef<HTMLDivElement>(null);
  const [bottomPadding, setBottomPadding] = useState(112); // fallback

  // PWA install: the shell is on every app route, so it captures the
  // browser's event and counts the visit (a new day or a new session) that
  // decides when the install prompt is offered.
  useEffect(() => {
    noteVisit();
    return captureInstallPrompt();
  }, []);

  const handleInstall = useCallback(async () => {
    await promptInstall();
  }, []);

  // `?more=1` / `?more=display` (src/lib/look/more-intent.ts): a show page's
  // More hands the app's More sheet or Display over with a link. Read once,
  // then cleared so Back and a reload do not open it again.
  useEffect(() => {
    const intent = moreIntent(window.location.search);
    if (!intent) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydration-safe: the URL is read once on the client, after the server's closed render
    if (intent === "display") setDisplayOpen(true);
    else setMobileMenuOpen(true);
    const { pathname, search, hash } = window.location;
    window.history.replaceState(window.history.state, "", pathname + withoutMore(search) + hash);
  }, []);

  // Load startup sound preference
  useEffect(() => {
    getPreference("startup-sound").then((v) => {
      if (v === "off") setStartupSoundOn(false);
    });
  }, []);

  const handleToggleStartupSound = useCallback(async () => {
    const next = !startupSoundOn;
    setStartupSoundOn(next);
    await setPreference("startup-sound", next ? "on" : "off");
    toast.info(next ? "Startup sound enabled" : "Startup sound disabled");
  }, [startupSoundOn]);

  // Measure actual nav + player height
  useEffect(() => {
    const measure = () => {
      // Whichever bar is on screen: the phone's tab bar, or Win98's taskbar
      // on a desktop (where the shell needs no bottom padding anyway).
      const bar = navRef.current?.offsetHeight ? navRef.current : taskbarRef.current;
      const navH = bar?.offsetHeight ?? 56;
      const playerH = playerRef.current?.offsetHeight ?? 56;
      setBottomPadding(navH + playerH);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (navRef.current) ro.observe(navRef.current);
    if (taskbarRef.current) ro.observe(taskbarRef.current);
    if (playerRef.current) ro.observe(playerRef.current);
    return () => ro.disconnect();
    // `look`: the Win98 look swaps the nav for its taskbar after hydration.
  }, [look]);

  // Easter egg triggers from search bar + keyboard shortcuts
  useHdEvent("easter-egg", (egg) => {
    if (egg) setActiveEgg(egg);
  });

  // Drives the nav tab's now-playing dot. The status bar selects its own.
  const isPlaying = usePlayerStore((s) => s.playing);

  // Show counts for AboutDialog
  const showCounts = useLiveQuery(async () => {
    const coastToCoast = await db.episodes.where("showType").equals("coast").count();
    const dreamland = await db.episodes.where("showType").equals("dreamland").count();
    const total = await db.episodes.count();
    return { coastToCoast, dreamland, specials: total - coastToCoast - dreamland };
  }, []);

  const handleAbout = useCallback(() => setAboutOpen(true), []);
  const handleCloseAbout = useCallback(() => setAboutOpen(false), []);
  const handleShortcuts = useCallback(() => setShortcutsOpen(true), []);
  const handleCloseShortcuts = useCallback(() => setShortcutsOpen(false), []);
  const handleClearLibrary = useCallback(() => setClearOpen(true), []);
  const handleClearCache = useCallback(() => setClearCacheOpen(true), []);

  // Listen for ? key to toggle shortcuts
  useHdEvent("toggle-shortcuts", () => setShortcutsOpen((prev) => !prev));

  // File > Export / Import My Data, and the mobile sheet's copies (HD-010).
  const userData = useUserDataTransfer();

  const menus = useShellMenus({
    onAbout: handleAbout,
    onShortcuts: handleShortcuts,
    onClearLibrary: handleClearLibrary,
    onClearCache: handleClearCache,
    startupSoundOn,
    onToggleStartupSound: handleToggleStartupSound,
    textScale,
    onSetTextScale: setTextScale,
    onInstall: installPrompt ? handleInstall : undefined,
    onExportData: userData.exportData,
    onImportData: userData.importData,
    onDisplay: handleDisplay,
  });

  return (
    <div
      className={cn(
        "flex flex-col h-screen w-screen h-dvh w-dvw overflow-hidden relative",
        className,
      )}
    >
      {/* Offline/online banner */}
      <OfflineIndicator />

      {/* Desert night sky */}
      <Starfield />
      {/* Bats, leaves or snow, in a holiday season (docs/seasons.md). */}
      <SeasonSky />

      {/* Skip link — first tab stop, so keyboard users aren't forced through
          the menu bar and every nav tab to reach the episode list. */}
      <a
        href="#hd-main"
        className={cn(
          "sr-only focus:not-sr-only",
          "focus:fixed focus:top-2 focus:left-2 focus:z-[200]",
          "focus:w98-raised-dark focus:bg-raised-surface",
          "focus:px-3 focus:py-2 focus:text-hd-12 focus:text-desktop-gray",
        )}
      >
        Skip to episode list
      </a>

      {/* Top menu bar — desktop only */}
      <header>
        <MenuBar
          menus={menus}
          variant="dark"
          className="flex-shrink-0 relative z-40 hidden md:flex"
          title={ghostToGhostMode ? "Ghost to Ghost AM" : undefined}
          onTitleClick={handleTitleClick}
        />
      </header>

      {/* Navigation tabs — desktop: top horizontal, mobile: bottom tab bar.
          Win98 keeps its taskbar on a desktop only: on a phone both looks
          have the one bottom tab bar (the lead for Jackson, 2026-12-21),
          Win98's drawn in its own gray and bevels (look-win98.css). Both
          are rendered and CSS picks, so a phone never paints the taskbar
          first and swaps after hydration. */}
      {look === "win98" && (
        <nav ref={taskbarRef} aria-label="Taskbar" className="hd-w98-taskbar-slot">
          <Win98Taskbar
            isAdmin={isAdmin}
            presence={presence}
            onAbout={handleAbout}
            onShortcuts={handleShortcuts}
            onSettings={() => setMobileMenuOpen(true)}
            onDisplay={handleDisplay}
          />
        </nav>
      )}
      <nav
        ref={navRef}
        aria-label={look === "win98" ? "Places" : undefined}
        data-phone-tabbar=""
        className={cn(
          // Mobile: fixed bottom tab bar with glass
          "fixed bottom-0 inset-x-0 z-30 glass-light glass-promote",
          "flex items-stretch justify-around",
          "pb-[var(--safe-bottom)] pl-[var(--safe-left)] pr-[var(--safe-right)]",
          look === "win98"
            ? "hd-w98-tabbar md:hidden"
            : // Desktop: static top nav
              "md:static md:justify-start md:gap-0 md:border-t-0 md:border-b md:border-bevel-dark/15 md:px-2 md:bg-midnight/80 md:backdrop-blur-xs md:pb-0",
        )}
      >
        {NAV_ITEMS.filter(({ path }) => showsNavPath(path, isAdmin)).map(({ label, path, nav, phoneOnly, icon }) => {
          const isActive = pathname === path;
          const showNowPlaying = path === "/library" && isPlaying && !isActive;
          // A live count on the tab is the whole discovery mechanism for the
          // community pages — the status bar indicator is desktop-only and
          // easy to miss, and nobody opens a statistics page speculatively.
          // Only shown when someone else is here too: a badge that reads "1"
          // because you are looking at it is noise. It shows the same number
          // as every other presence surface — it used to show online − 1,
          // which put a 7 on the tab next to an 8 in the status bar.
          const showPresence = path === "/stats" && presence.online > 1 && !isActive;
          return (
            <button
              key={path}
              onClick={() => router.push(path)}
              aria-current={isActive ? "page" : undefined}
              // A hook for the preview looks' tab icons (src/styles/look-*.css).
              data-nav={nav}
              className={cn(
                "w98-font cursor-pointer select-none transition-colors-fast relative",
                "flex flex-col items-center justify-center h-[var(--hd-phone-bar)] flex-1 min-w-0 text-hd-13 gap-1",
                "md:flex-row md:flex-none md:h-auto md:min-h-0 md:px-3 md:py-1.5 md:text-hd-11 md:gap-0",
                phoneOnly && "md:hidden",
                isActive
                  ? "text-desktop-gray md:border-b-2 md:border-b-desert-amber"
                  : "text-bevel-dark active:text-desktop-gray md:hover:text-desktop-gray md:border-b-2 md:border-b-transparent",
              )}
            >
              {look === "win98" && <Win98Icon name={icon} size={16} className="flex-shrink-0" />}
              <span className="whitespace-nowrap">{label}</span>
              {/* Mobile: amber dot indicator for active tab */}
              {isActive && look !== "win98" && (
                <span className="w-[4px] h-[4px] rounded-full bg-desert-amber md:hidden" />
              )}
              {showNowPlaying && (
                <span className="absolute top-2 right-[calc(50%-18px)] md:-top-0.5 md:right-auto md:left-1/2 w-[5px] h-[5px] rounded-full bg-red-500 animate-on-air" />
              )}
              {showPresence && (
                <span
                  // Beside the icon's top right, never on it (the lead,
                  // 2026-12-21: the "23" sat on the Stats icon).
                  className="hd-tab-badge absolute top-0.5 left-[calc(50%+12px)] md:top-0.5 md:left-auto md:right-1 flex items-center gap-[3px] text-hd-micro text-static-green tabular-nums pointer-events-none"
                  title={`${presence.online} people online right now`}
                  {...presenceAttrs("badge", presence)}
                >
                  <span className="w-[5px] h-[5px] rounded-full bg-static-green animate-on-air" />
                  {presence.online}
                </span>
              )}
            </button>
          );
        })}
        {/* Mobile-only more tab */}
        <button
          onClick={() => setMobileMenuOpen(true)}
          className={cn(
            "w98-font cursor-pointer select-none transition-colors-fast",
            "flex flex-col items-center justify-center h-[var(--hd-phone-bar)] flex-1 min-w-0 text-hd-13 gap-1",
            "text-bevel-dark active:text-desktop-gray",
            "md:hidden",
          )}
          aria-label="More options"
          aria-haspopup="dialog"
          data-nav="more"
        >
          {look === "win98" && <Win98Icon name="start" size={16} className="flex-shrink-0" />}
          <span className="whitespace-nowrap">More</span>
        </button>
      </nav>

      {/* Main content area — padded on mobile to clear fixed player + tab bar */}
      {/* `relative` without a z-index on purpose. `z-10` here made <main> a
          stacking context, which capped everything inside it below the player
          (z-20) and the tab bar (z-30) — so the library's z-50 bottom sheets
          painted *underneath* them and the bottom ~120px of every episode
          detail (Delete/Edit/Flag, More Like This) was unreachable on mobile.
          With z-auto, main still paints above the Starfield (which precedes it
          in DOM order and is also z-auto), the player and nav still sit above
          the page content via their explicit z-indices, and the sheets can
          finally rise above both. */}
      <main
        id="hd-main"
        tabIndex={-1}
        // The top inset on a phone, for every page (2026-10-01). viewportFit is
        // "cover", and an in-app browser (WKWebView) or Chrome on iOS can draw
        // the page under the status bar, where Safari reports no inset. Only
        // the radio padded it, so on /live "Call in", once Listen live left the
        // top of the column, sat under the status bar.
        className="flex-1 overflow-hidden relative pt-[var(--safe-top)] md:pt-0 md:pb-0"
        style={{ paddingBottom: `calc(${bottomPadding}px + var(--safe-bottom))` }}
      >
        <PageTransition>{children}</PageTransition>
      </main>

      {/* Mini player slot — mobile: fixed above tab bar; desktop: static */}
      {player && (
        <section aria-label="Audio player" ref={playerRef} className={cn(
          // On the bar, whatever its height (--hd-phone-bar, globals.css).
          "hd-phone-player fixed bottom-[calc(var(--hd-phone-bar)+var(--safe-bottom))] inset-x-0 z-20",
          "md:static md:flex-shrink-0 md:relative md:z-10",
        )}>
          {player}
        </section>
      )}

      {/* Bottom status bar — desktop only. Hidden on the footer, not the bar:
          .w98-statusbar-dark is unlayered CSS and its display: flex beats a
          `hidden` utility on the same element. Phones drew it under the tab
          bar until 2026-10-01 (e2e/phone-chrome.spec.ts). */}
      <footer className="hidden md:block">
        <StatusBar episodeCount={episodeCount} presence={presence} countTimedOut={countTimedOut} onRetryCount={onRetryCount} />
      </footer>

      {/* Global context menu */}
      <ContextMenu />

      {/* Toast notifications */}
      <Toaster />
      <FeedbackHost />
      <SyncHost />

      {/* Each is gated on its own open state, not merely lazily imported: these
          components render null when closed, so mounting them unconditionally
          would fetch every chunk on load and defeat the split entirely. */}
      {aboutOpen && (
        <AboutDialog open onClose={handleCloseAbout} isAdmin={isAdmin} episodeCount={episodeCount ?? 0} showCounts={showCounts} />
      )}
      {shortcutsOpen && (
        <ShortcutsDialog open onClose={handleCloseShortcuts} isAdmin={isAdmin} />
      )}
      {clearOpen && <ClearLibraryDialog open onClose={() => setClearOpen(false)} />}
      {clearCacheOpen && <ClearCacheDialog open onClose={() => setClearCacheOpen(false)} />}
      {userData.pending && (
        <ImportDataDialog
          fileName={userData.pending.fileName}
          summary={userData.pending.summary}
          importing={userData.importing}
          onConfirm={userData.confirmImport}
          onClose={userData.cancelImport}
        />
      )}

      {displayOpen &&
        (look === "win98" ? (
          <DisplayProperties onClose={() => setDisplayOpen(false)} />
        ) : (
          <NightDisplay onClose={() => setDisplayOpen(false)} />
        ))}

      {/* Win98 is the default: a first visit is offered Night, once. */}
      {look === "win98" && <NightOffer bottomPx={bottomPadding} />}

      {/* Command palette (Ctrl+K / Cmd+K) */}
      {paletteOpen && <CommandPalette open onClose={() => setPaletteOpen(false)} />}

      {/* Admin password dialog — opened by the "admin-prompt" event */}
      <AdminPromptDialog />

      {/* Easter egg overlays — 401 lines reachable only by secret input, so
          the chunk is fetched at the moment one actually triggers. */}
      {activeEgg && (
        <EasterEggOverlays active={activeEgg} onDismiss={dismissEgg} onGhostToggle={() => setGhostToGhostMode((g) => !g)} />
      )}

      {/* Mobile menu sheet */}
      <MobileMenuSheet
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        isAdmin={isAdmin}
        onAbout={handleAbout}
        startupSoundOn={startupSoundOn}
        onToggleStartupSound={handleToggleStartupSound}
        presence={presence}
        textScale={textScale}
        onCycleTextScale={cycleTextScale}
        onExportData={userData.exportData}
        onImportData={userData.importData}
        onDisplay={handleDisplay}
        lookLabel={LOOK_LABELS[look]}
        extras={
          look === "win98"
            ? [
                { id: "run", label: "Run...", icon: "\u25B6", onSelect: () => phoneStart.open("run") },
                { id: "help", label: "Help", icon: "?", onSelect: () => phoneStart.open("help") },
                { id: "shutdown", label: "Shut Down...", icon: "\u25A0", onSelect: () => phoneStart.open("shutdown") },
              ]
            : undefined
        }
      />
      {look === "win98" && (
        <PhoneStartOverlays overlay={phoneStart.overlay} onOverlay={phoneStart.open} onAbout={handleAbout} onDisplay={handleDisplay} />
      )}
    </div>
  );
}
