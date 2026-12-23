import { NextResponse, type NextRequest } from "next/server";
import { isLook, LOOK_COOKIE } from "@/lib/look/look";
import { DIAL_HREF } from "@/lib/look/nav";
import { WHATS_NEW_PATH } from "@/lib/whats-new/entries";

/**
 * Page requests. The look itself is a rewrite in next.config.ts (see there for
 * why it is not done here); this only:
 *
 *   - sends /radio to the Library's Dial mode, in both looks (src/lib/look/nav.ts);
 *   - sends /changelog and /patch-notes to the Station Log, /whats-new;
 *   - sends a path that names a look (/night/library) to the page's one URL
 *     (/library), so a look is never a second address for a page;
 *   - removes the owner's preview cookies from before the looks went public: a
 *     signed, HttpOnly `hd_look` that script cannot overwrite, so the Display
 *     setting could never change it, and its script-readable copy. Only the
 *     server can remove the first.
 */
/** Other names for /whats-new (the lead, 2026-12-23: a listener looked for patch notes). */
export const LOG_ALIASES = new Set(["/changelog", "/patch-notes"]);

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/radio") {
    return NextResponse.redirect(new URL(DIAL_HREF, request.url), 308);
  }
  // The names people try for a changelog all lead to the Station Log.
  if (LOG_ALIASES.has(pathname)) {
    return NextResponse.redirect(new URL(WHATS_NEW_PATH, request.url), 308);
  }
  // A moment has one address, /show/<slug>?t=<seconds>: the page it is
  // rewritten to (next.config.ts) is not a second one.
  const moment = MOMENT_PATH.exec(pathname);
  if (moment) {
    const url = new URL(request.url);
    url.pathname = `/show/${moment[1]}`;
    url.search = `?t=${moment[2]}`;
    return NextResponse.redirect(url, 308);
  }
  // One URL per page: the look is the cookie's business, never the path's.
  const named = LOOK_IN_PATH.exec(pathname);
  if (named) {
    const url = new URL(request.url);
    url.pathname = named[1] || "/";
    return NextResponse.redirect(url, 308);
  }
  const raw = request.cookies.get(LOOK_COOKIE)?.value;
  const legacyView = request.cookies.has(LEGACY_VIEW_COOKIE);
  if ((raw === undefined || isLook(raw)) && !legacyView) return NextResponse.next();
  const res = NextResponse.next();
  if (raw !== undefined && !isLook(raw)) res.cookies.delete(LOOK_COOKIE);
  if (legacyView) res.cookies.delete(LEGACY_VIEW_COOKIE);
  return res;
}

const LEGACY_VIEW_COOKIE = "hd_look_view";
const LOOK_IN_PATH = /^\/(?:win98|night)(\/.*)?$/;
const MOMENT_PATH = /^\/(?:(?:win98|night)\/)?show\/([^/]+)\/moment\/(\d{1,5})\/?$/;

export const config = {
  // Pages only. Share cards (opengraph-image, twitter-image) are served from
  // outside the look segment, so their URLs carry no look.
  matcher: [
    "/((?!api/|live-api/|mirror/|_next/|seed/|fonts/|icons/|audio/|.*opengraph-image|.*twitter-image|.*\\.[a-z0-9]+$).*)",
  ],
};
