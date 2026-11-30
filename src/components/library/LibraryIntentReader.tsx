"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { useAppPathname } from "@/hooks/useAppPathname";
import {
  parseLibraryIntent,
  hasIntent,
  hasOneShotParams,
  withoutOneShotParams,
  type LibraryIntent,
} from "@/lib/library/intents";

/**
 * Reads the Library's address (src/lib/library/intents.ts) and hands what it
 * asks for to the page: on mount, and whenever a client-side navigation
 * brings new parameters to an already-mounted library.
 *
 * One-shot actions (shuffle, scroll, show, resume) are cleared from the
 * address bar once read, so a reload does not shuffle again. The state
 * (view, search, sort, tab, year, filters) stays: useLibraryUrlState keeps it
 * there. The clear is `history.replaceState`, which Next's router observes
 * (useSearchParams follows it), not `router.replace`: that is a soft
 * navigation with a server round trip for the RSC payload, and under load
 * the parameters sat in the address bar for over ten seconds.
 *
 * A change of address that was the Library's own write (`isOwnSearch`, from
 * useLibraryUrlState) is not handed back: the state it describes is already
 * the page's. `onRead` fires once, after the first read, so the writer knows
 * the address the page loaded with has been taken in.
 *
 * A component rather than a hook in the page: `useSearchParams()` needs a
 * Suspense boundary to prerender, and wrapping this alone keeps the rest of
 * the library in the static HTML.
 */
export function LibraryIntentReader({
  onIntent,
  isOwnSearch,
  onRead,
}: {
  onIntent: (intent: LibraryIntent) => void;
  isOwnSearch?: (search: string) => boolean;
  onRead?: () => void;
}) {
  const params = useSearchParams();
  const pathname = useAppPathname();
  const deliver = useEffectEvent(onIntent);
  const isOwn = useEffectEvent((search: string) => isOwnSearch?.(search) ?? false);
  const read = useEffectEvent(() => onRead?.());
  // The query string last acted on. Development's double effect would
  // otherwise shuffle twice; and it moves on to the cleared address once the
  // one-shots are gone, so asking for the same shuffle again still works.
  const handled = useRef<string | null>(null);
  // The address the clear left behind: when the router catches up with it,
  // there is nothing new to read.
  const cleared = useRef<string | null>(null);
  const first = useRef(true);

  const search = params.toString();
  useEffect(() => {
    if (search === cleared.current) {
      handled.current = search;
      return;
    }
    if (handled.current === search) return;
    handled.current = search;
    cleared.current = null;
    const current = new URLSearchParams(search);
    const own = isOwn(search);
    if (hasOneShotParams(current)) {
      const rest = withoutOneShotParams(search);
      window.history.replaceState(null, "", `${pathname}${rest}`);
      cleared.current = rest.replace(/^\?/, "");
    }
    if (!own) {
      const intent = parseLibraryIntent(current);
      if (hasIntent(intent)) deliver(intent);
    }
    if (first.current) {
      first.current = false;
      read();
    }
  }, [search, pathname]);

  return null;
}
