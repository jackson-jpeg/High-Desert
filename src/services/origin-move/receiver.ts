/**
 * The bare half of the one-time move (protocol.ts has the why), run by the
 * hidden `/move-receiver` page.
 *
 * Says it is ready to www (and to nothing else), takes one message from
 * exactly the www origin, and:
 *   1. seeds the library if this profile has none (episodes travel by
 *      fileHash, and an empty library would match none of them);
 *   2. validates the data as Import does (`parseUserData`: refused whole if
 *      anything is malformed);
 *   3. merges it with Import's add-only merge, in one transaction;
 *   4. proves it: an import of the same data must now change nothing;
 *   5. copies the `hd-*` localStorage keys this profile lacks (never overwrites);
 * and answers with the summary, or with why it refused. Nothing is deleted.
 * Before any of it: without first-party storage access (WebKit partitions a
 * frame's IndexedDB) it refuses `partitioned`, writing nothing.
 */
import { db } from "@/db";
import { seedLibraryIfEmpty } from "@/db/seed";
import {
  importUserData,
  isEmptyImport,
  parseUserData,
  previewUserDataImport,
} from "@/services/user-data/portable";
import { mergeLocal, wwwOriginFor, type FromReceiver, type ToReceiver } from "./protocol";

export interface ReceiverDeps {
  /** Does this frame see bare's own storage? False in WebKit (protocol.ts). */
  storageAccess: () => Promise<boolean>;
  seed: () => Promise<unknown>;
  /** Episodes in this library after the seed: none means nothing could match. */
  libraryCount: () => Promise<number>;
  importData: typeof importUserData;
  preview: typeof previewUserDataImport;
}

const realDeps: ReceiverDeps = {
  storageAccess: async () =>
    typeof document.hasStorageAccess !== "function" || (await document.hasStorageAccess()),
  seed: seedLibraryIfEmpty,
  libraryCount: () => db.episodes.count(),
  importData: importUserData,
  preview: previewUserDataImport,
};

/** Handle one move. Exported for tests; `installReceiver` wires it to the window. */
export async function receiveMove(
  msg: unknown,
  storage: Pick<Storage, "getItem" | "setItem">,
  deps: ReceiverDeps = realDeps,
): Promise<FromReceiver> {
  const m = msg as Partial<ToReceiver> | null;
  if (!m || m.type !== "hd-move") return { type: "hd-move-result", ok: false, reason: "not-a-move" };
  const parsed = parseUserData(JSON.stringify(m.data ?? null));
  if (!parsed.ok) return { type: "hd-move-result", ok: false, reason: `invalid: ${parsed.reason}` };
  if (!(await deps.storageAccess())) return { type: "hd-move-result", ok: false, reason: "partitioned" };
  await deps.seed();
  // An empty library matches nothing, and "nothing left to import" would
  // then read as verified with nothing moved.
  if ((await deps.libraryCount()) === 0) return { type: "hd-move-result", ok: false, reason: "no-library" };
  const summary = await deps.importData(parsed.data);
  const again = await deps.preview(parsed.data);
  if (!isEmptyImport(again)) return { type: "hd-move-result", ok: false, reason: "not-verified" };
  const local = m.local && typeof m.local === "object" ? (m.local as Record<string, string>) : {};
  const localCopied = mergeLocal(storage, local);
  return { type: "hd-move-result", ok: true, summary, localCopied };
}

/** Wire the receiver to this window: ready to www, one move at a time. Returns the teardown. */
export function installReceiver(win: Window = window, deps: ReceiverDeps = realDeps): () => void {
  const www = wwwOriginFor(win.location);
  const parent = win.parent;
  if (!parent || parent === win) return () => {};
  let busy = false;
  const onMessage = (e: MessageEvent) => {
    if (e.origin !== www || e.source !== parent || busy) return;
    busy = true;
    receiveMove(e.data, win.localStorage, deps)
      .catch((err): FromReceiver => ({ type: "hd-move-result", ok: false, reason: String(err) }))
      .then((reply) => parent.postMessage(reply, www))
      .finally(() => {
        busy = false;
      });
  };
  win.addEventListener("message", onMessage);
  // Delivered only if the parent really is www: postMessage drops it otherwise.
  parent.postMessage({ type: "hd-move-ready" } satisfies FromReceiver, www);
  return () => win.removeEventListener("message", onMessage);
}
