"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import {
  changedStateParams,
  libraryStateFrom,
  librarySearchFor,
  type LibraryUrlState,
} from "@/lib/library/intents";

/** How long the search box waits after the last keystroke before the address bar follows. */
export const SEARCH_URL_DEBOUNCE_MS = 400;

/**
 * Keeps the Library's state in the address bar (src/lib/library/intents.ts,
 * "State"), so a filtered view or a dial year can be shared and Back undoes
 * a change.
 *
 * - **Writes** follow the state: a push for a discrete change (view, tab,
 *   sort, year, a filter), a replace SEARCH_URL_DEBOUNCE_MS after the last
 *   keystroke when only the search changed, and a replace for a change that
 *   came from the URL itself (the first read, an intent, Back) or from
 *   `replaceNextWrite(["year"])` (the dial dragged into another year). Native
 *   `history.pushState`/`replaceState`, which Next's router observes, never
 *   `router.push`: that would be a server round trip per keystroke.
 * - **Back/forward** (popstate) re-reads the whole state from the address,
 *   defaults for what it lacks, and hands it to `applyFull`.
 * - **Nothing is written before `markRead()`**: until LibraryIntentReader has
 *   read the address the page loaded with, the state is still the defaults,
 *   and writing it would erase the very parameters about to be applied.
 *
 * `isOwnSearch(search)` tells the reader that a change of address was this
 * hook's own write (or a popstate it has already applied), so the reader does
 * not hand the same state back: re-applying the search box mid-typing would
 * eat what was typed after the write.
 */
export function useLibraryUrlState({
  state,
  applyFull,
}: {
  state: LibraryUrlState;
  applyFull: (state: LibraryUrlState) => void;
}): {
  markRead: () => void;
  noteExternal: () => void;
  replaceNextWrite: (params: readonly string[]) => void;
  isOwnSearch: (search: string) => boolean;
} {
  // State, not a ref: the first write must come a render after the read, when
  // what the reader handed over (and the tab's restored view) is in `state`.
  // In the commit that reads the address, `state` is still the defaults.
  const [ready, setReady] = useState(false);
  // The next write is a replace: the change came from the URL, not the listener.
  const replaceNext = useRef(true);
  // Parameters whose next change is a replace (the dial dragged into another
  // year). Only a write that changes nothing else uses it: a view change
  // landing in the same commit is still a push.
  const replaceOnly = useRef<ReadonlySet<string> | null>(null);
  // The query string (no "?", URLSearchParams spelling) last written or applied here.
  const lastSeen = useRef<string | null>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stateRef = useRef(state);
  // Before the writer below, so it reads this render's state; the typing
  // timer reads it when it fires, i.e. whatever was typed by then.
  useEffect(() => {
    stateRef.current = state;
  });
  // Bumped whenever a change arrives from the URL, so the writer runs even
  // when that change left the state as it was.
  const [applied, setApplied] = useState(0);

  const key = librarySearchFor("", state);

  const write = useCallback((mode: "push" | "replace") => {
    const target = librarySearchFor(window.location.search, stateRef.current);
    lastSeen.current = target;
    const url = `${window.location.pathname}${target ? `?${target}` : ""}${window.location.hash}`;
    if (mode === "push") window.history.pushState(null, "", url);
    else window.history.replaceState(null, "", url);
  }, []);

  const clearTyping = useCallback(() => {
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = null;
  }, []);

  useEffect(() => {
    if (!ready) return;
    const now = new URLSearchParams(window.location.search).toString();
    const desired = librarySearchFor(now, stateRef.current);
    if (desired === now) {
      replaceNext.current = false;
      replaceOnly.current = null;
      clearTyping();
      lastSeen.current = now;
      return;
    }
    if (replaceNext.current) {
      replaceNext.current = false;
      clearTyping();
      write("replace");
      return;
    }
    const changed = changedStateParams(now, desired);
    const only = replaceOnly.current;
    if (only && changed.every((p) => only.has(p))) {
      replaceOnly.current = null;
      clearTyping();
      write("replace");
      return;
    }
    if (changed.length === 1 && changed[0] === "q") {
      // Typing: one replace once the listener pauses, never an entry per letter.
      clearTyping();
      typingTimer.current = setTimeout(() => {
        typingTimer.current = null;
        write("replace");
      }, SEARCH_URL_DEBOUNCE_MS);
      return;
    }
    clearTyping();
    write("push");
  }, [key, applied, ready, write, clearTyping]);

  useEffect(() => clearTyping, [clearTyping]);

  const applyFromPop = useEffectEvent(() => {
    clearTyping();
    const params = new URLSearchParams(window.location.search);
    lastSeen.current = params.toString();
    replaceNext.current = true;
    applyFull(libraryStateFrom(params));
    setApplied((n) => n + 1);
  });

  useEffect(() => {
    const onPop = () => applyFromPop();
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const noteExternal = useCallback(() => {
    replaceNext.current = true;
    setApplied((n) => n + 1);
  }, []);

  const markRead = useCallback(() => {
    replaceNext.current = true;
    setReady(true);
  }, []);

  const replaceNextWrite = useCallback((params: readonly string[]) => {
    replaceOnly.current = new Set(params);
  }, []);

  const isOwnSearch = useCallback((search: string) => {
    return lastSeen.current !== null && new URLSearchParams(search).toString() === lastSeen.current;
  }, []);

  return { markRead, noteExternal, replaceNextWrite, isOwnSearch };
}
