/**
 * The sync code (2026-12-07, Jackson: "free", Inbox 04c14971; docs/sync.md).
 *
 * A listener's library lives only in this browser. A sync code carries it to
 * another device with no account: the code is the only key, and the server
 * holds ciphertext it cannot read under an id it cannot turn back into the code.
 *
 *   - **The code** is 20 random characters of Crockford base32 (100 bits),
 *     shown as `HD-XXXX-XXXX-XXXX-XXXX-XXXX`. Typing is forgiving: any case,
 *     any dashes or spaces, O for 0 and I or L for 1.
 *   - **The box id** the server files it under is SHA-256 of the code, hex:
 *     enough to find the box, never enough to read it.
 *   - **The key** is HKDF-SHA-256 from the code to AES-GCM 256. Each upload
 *     has a fresh 12-byte IV, and the box id is the additional data, so a box
 *     moved under another id does not open.
 *   - **The plaintext** is the Export file (`buildUserDataExport`), gzipped
 *     where the browser can (`CompressionStream`).
 */

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const CODE_CHARS = 20;
const enc = new TextEncoder();

/** A new code from the browser's own randomness, grouped for reading aloud. */
export function newSyncCode(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  const bytes = random(CODE_CHARS);
  let out = "";
  // 256 is a multiple of 32, so a byte mod 32 is uniform.
  for (let i = 0; i < CODE_CHARS; i++) out += ALPHABET[bytes[i] % 32];
  return formatSyncCode(out);
}

/** `HD-XXXX-XXXX-XXXX-XXXX-XXXX` from the 20 bare characters. */
export function formatSyncCode(bare: string): string {
  return `HD-${bare.match(/.{4}/g)!.join("-")}`;
}

/**
 * The 20 bare characters a typed code stands for, or null when it is not one.
 * Forgiving the way Crockford base32 is: case, dashes, spaces, an `HD`
 * prefix, O for 0, I and L for 1.
 */
export function normalizeSyncCode(typed: string): string | null {
  let s = typed.toUpperCase().replace(/[\s-]/g, "");
  if (s.length === CODE_CHARS + 2 && s.startsWith("HD")) s = s.slice(2);
  s = s.replace(/O/g, "0").replace(/[IL]/g, "1");
  if (s.length !== CODE_CHARS) return null;
  for (const ch of s) if (!ALPHABET.includes(ch)) return null;
  return s;
}

function hex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function fromBase64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export interface SyncKeys {
  /** The box's id on the server: SHA-256 of the code, 64 hex characters. */
  id: string;
  key: CryptoKey;
}

/** The box id and the key for a normalized code. */
export async function syncKeys(bare: string): Promise<SyncKeys> {
  const id = hex(await crypto.subtle.digest("SHA-256", enc.encode(`hd-sync-id:${bare}`)));
  const ikm = await crypto.subtle.importKey("raw", enc.encode(bare), "HKDF", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: enc.encode("hd-sync-v1"), info: enc.encode("box-key") },
    ikm,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  return { id, key };
}

/** What the server stores: the ciphertext and how to open it, nothing else. */
export interface SealedBox {
  iv: string;
  enc: "gzip" | "none";
  data: string;
}

async function through(bytes: Uint8Array, stream: { readable: ReadableStream; writable: WritableStream }): Promise<Uint8Array> {
  const out = new Response(new Response(bytes as BodyInit).body!.pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

const canGzip = () => typeof CompressionStream === "function" && typeof DecompressionStream === "function";

export async function seal(keys: SyncKeys, plaintext: string): Promise<SealedBox> {
  const raw = enc.encode(plaintext);
  const gz = canGzip();
  const body = gz ? await through(raw, new CompressionStream("gzip")) : raw;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(keys.id) }, keys.key, body as BufferSource);
  return { iv: toBase64(iv), enc: gz ? "gzip" : "none", data: toBase64(new Uint8Array(ct)) };
}

/** The plaintext, or null when the box does not open with these keys. */
export async function open(keys: SyncKeys, box: SealedBox): Promise<string | null> {
  let body: Uint8Array;
  try {
    const pt = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64(box.iv) as BufferSource, additionalData: enc.encode(keys.id) },
      keys.key,
      fromBase64(box.data) as BufferSource,
    );
    body = new Uint8Array(pt);
  } catch {
    return null;
  }
  if (box.enc === "gzip") {
    if (!canGzip()) return null;
    body = await through(body, new DecompressionStream("gzip"));
  }
  return new TextDecoder().decode(body);
}
