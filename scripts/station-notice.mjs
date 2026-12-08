#!/usr/bin/env node
/**
 * A "From the station" line in the phone lines around anything that takes
 * highdesert.space down, even for seconds (Jackson's standing rule, relayed by
 * the lead 2026-12-07): a warning before, an apology after. scripts/deploy.sh
 * runs it around every restart (HD_NOTICE_CMD); by hand:
 *
 *   node scripts/station-notice.mjs before|after|after-rollback
 *
 * It posts to the chat's own admin route on loopback with LIVE_ADMIN_TOKEN
 * (the environment, else /root/.high-desert-live.env). The chat is its own
 * unit and stays up through a web restart, so the lines carry the warning.
 * It never fails the caller's work: any problem is exit 2, a warning.
 */
import { readFileSync } from "node:fs";

export const NOTICES = {
  before: "Heads up from the station: High Desert restarts in a moment for an update. If your show stops, wait a few seconds and press play.",
  after: "Sorry for the hiccup. The update is in and the station is back on the air. Thanks for listening.",
  "after-rollback": "Sorry for the hiccup. The station is back on the air. Thanks for your patience.",
};

function token() {
  if (process.env.LIVE_ADMIN_TOKEN) return process.env.LIVE_ADMIN_TOKEN;
  const file = process.env.LIVE_ENV_FILE ?? "/root/.high-desert-live.env";
  const line = readFileSync(file, "utf8").split("\n").find((l) => l.startsWith("LIVE_ADMIN_TOKEN="));
  return line ? line.slice("LIVE_ADMIN_TOKEN=".length).trim().replace(/^["']|["']$/g, "") : "";
}

async function main(kind) {
  const text = NOTICES[kind];
  if (!text) {
    console.error(`station-notice: say before, after or after-rollback (got ${kind ?? "nothing"})`);
    return 2;
  }
  const url = process.env.LIVE_NOTICE_URL ?? "http://127.0.0.1:3005/live-api/admin/notice";
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { authorization: `Bearer ${token()}`, "content-type": "application/json", origin: "https://highdesert.space" },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      console.error(`station-notice: the chat said ${res.status}`);
      return 2;
    }
    console.log(`station-notice: posted (${kind})`);
    return 0;
  } catch (err) {
    console.error(`station-notice: not posted (${err.message})`);
    return 2;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await main(process.argv[2]);
