import { ChristmasLights } from "@/components/desktop/ChristmasLights";
import Link from "next/link";
import type { ReactNode } from "react";
import { ShowTaskbar } from "./ShowTaskbar";

/**
 * The frame around show, guest, topic, Tonight and archive pages (docs/show-pages.md):
 * a server-rendered page, not the app shell. Everything on it is in the HTML
 * the server sends, so it reads, links and plays with JavaScript off.
 *
 * It is a first screen for someone who arrived from a search or a shared link,
 * so it says what the site is in one line and offers the two ways in: the
 * station (Live) and the archive (Library). Each look draws it in its own
 * chrome through the `hd-show-*` class hooks (src/styles/look-win98.css,
 * src/styles/look-night.css, src/styles/show-pages.css): Win98 windows on the
 * app's own desktop, over the app's own taskbar (ShowTaskbar, views plan item
 * 4: "one site"), its menu bar header hidden; Night the dark glass of the app
 * under the header.
 */

/**
 * The root layout's boot screen (#app-loading) covers the page until the app
 * marks itself hydrated, or for 6 s. A show page has no app to wait for, and
 * without JavaScript nothing would ever dismiss it. Hoisted into <head> by
 * React (`precedence`), so it applies before the screen can paint.
 */
export const NO_BOOT_CSS = "#app-loading{display:none!important}";

/** The one line that says what High Desert is. */
export function siteIntro(showCount: number): string {
  return showCount > 0
    ? `High Desert plays Art Bell's late night radio free: ${showCount.toLocaleString("en-US")} shows from the archive, and a station that airs them around the clock.`
    : "High Desert plays Art Bell's late night radio free, and a station that airs it around the clock.";
}

/** The intro's one line on a phone. */
export const SHORT_INTRO = "High Desert plays Art Bell's late night radio, free, around the clock.";

const navLink =
  "hd-show-nav-link min-h-touch md:min-h-0 inline-flex items-center whitespace-nowrap px-2 text-hd-body text-desktop-gray hover:text-desert-amber transition-colors-fast";
const footLink = "text-signal-blue hover:text-desktop-gray min-h-touch min-w-touch md:min-h-0 md:min-w-0 inline-flex items-center";

export function ShowShell({ children }: { children: ReactNode }) {
  const count = Number(process.env.NEXT_PUBLIC_CATALOG_COUNT || 0);
  return (
    <div className="hd-show-page min-h-dvh bg-midnight text-desktop-gray [color-scheme:dark] flex flex-col">
      <style href="hd-show-no-boot" precedence="high">
        {NO_BOOT_CSS}
      </style>
      <header className="hd-show-header w98-raised-dark bg-raised-surface">
        <div className="max-w-3xl mx-auto px-4 py-1 flex items-center gap-2">
          <Link
            href="/"
            className="hd-show-brand w98-font text-hd-title font-bold tracking-widest text-desert-amber min-h-touch md:min-h-0 inline-flex items-center mr-auto"
          >
            HIGH DESERT
          </Link>
          <nav aria-label="Site" className="hd-show-nav flex items-center gap-1">
            <Link href="/live" className={navLink}>
              Live
            </Link>
            <Link href="/library" className={navLink}>
              Library
            </Link>
            <Link href="/shows" className={navLink}>
              All shows
            </Link>
            <Link href="/tonight" className={`${navLink} max-sm:hidden`}>
              Tonight
            </Link>
            <Link href="/topics" className={`${navLink} max-sm:hidden`}>
              Topics
            </Link>
          </nav>
        </div>
      </header>
      {/* Christmas: the string of lights under the bar; in Win98, whose show
          pages hide that bar, the page's top line (seasons.css). */}
      <ChristmasLights className="hd-xmas-lights-show" id="show" />
      <div className="hd-show-intro border-b border-bevel-dark/15">
        <div className="max-w-3xl mx-auto px-4 py-2 flex flex-col md:flex-row md:items-center gap-2 md:gap-4">
          {/* A phone gets the one line and two short buttons on one row
              (2026-12-21: three lines and two-line buttons filled the band). */}
          <p className="hd-show-intro-text text-hd-body text-desktop-gray flex-1">
            <span className="max-md:hidden">{siteIntro(count)}</span>
            <span className="md:hidden" data-testid="show-intro-short">{SHORT_INTRO}</span>
          </p>
          <div className="hd-show-ways flex flex-wrap gap-2">
            <Link
              href="/live"
              className="hd-show-way hd-show-way-live w98-raised-dark bg-raised-surface w98-font text-hd-body text-desert-amber px-3 min-h-touch inline-flex items-center whitespace-nowrap"
            >
              {/* One inline run: as direct children of the inline-flex link, the
                  words became separate flex items and lost the spaces between
                  them ("Listento the stationnow"). */}
              <span>
                Listen<span className="max-md:hidden"> to the station</span> now
              </span>
            </Link>
            <Link
              href="/library"
              className="hd-show-way hd-show-way-library w98-raised-dark bg-raised-surface w98-font text-hd-body text-desktop-gray px-3 min-h-touch inline-flex items-center whitespace-nowrap"
            >
              Browse the Library
            </Link>
          </div>
        </div>
      </div>
      <main className="hd-show-main flex-1 w-full max-w-3xl mx-auto px-4 py-5 md:py-8">{children}</main>
      <footer className="hd-show-footer border-t border-bevel-dark/15">
        <div className="max-w-3xl mx-auto px-4 py-4 text-hd-caption text-bevel-dark flex flex-col gap-2">
          <p>High Desert is a free player for the Art Bell radio archive. The audio streams from archive.org.</p>
          <nav aria-label="More of High Desert" className="hd-show-footer-nav flex flex-wrap gap-x-4 gap-y-1">
            <Link href="/live" className={footLink}>
              The station
            </Link>
            <Link href="/library" className={footLink}>
              The Library
            </Link>
            <Link href="/shows" className={footLink}>
              Every show, by year
            </Link>
            <Link href="/tonight" className={footLink}>
              Tonight on High Desert
            </Link>
            <Link href="/topics" className={footLink}>
              Topics
            </Link>
            <Link href="/privacy" className={footLink}>
              Privacy
            </Link>
          </nav>
        </div>
      </footer>
      <ShowTaskbar />
    </div>
  );
}
