// @vitest-environment node
import { describe, it, expect, afterEach } from "vitest";
import { execFile } from "node:child_process";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";

/**
 * scripts/station-notice.mjs: the phone lines' warning and apology around a
 * restart (deploy.sh runs it). Against a stub chat on loopback, never the real one.
 */

const SCRIPT = path.join(process.cwd(), "scripts/station-notice.mjs");
const { NOTICES } = (await import(SCRIPT)) as { NOTICES: Record<string, string> };

let server: Server | null = null;
afterEach(() => new Promise<void>((r) => (server ? server.close(() => r()) : r())));

function chat(status: number): Promise<{ url: string; got: { auth?: string; body: string }[] }> {
  const got: { auth?: string; body: string }[] = [];
  server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      got.push({ auth: req.headers.authorization, body });
      res.writeHead(status, { "content-type": "application/json" }).end("{}");
    });
  });
  return new Promise((r) => server!.listen(0, "127.0.0.1", () => r({ url: `http://127.0.0.1:${(server!.address() as AddressInfo).port}/live-api/admin/notice`, got })));
}

function run(kind: string, url: string): Promise<{ code: number; out: string }> {
  return new Promise((resolve) =>
    execFile("node", [SCRIPT, kind], { env: { ...process.env, LIVE_NOTICE_URL: url, LIVE_ADMIN_TOKEN: "t0ken" } }, (err, so, se) =>
      resolve({ code: err ? ((err as { code?: number }).code ?? 1) : 0, out: so + se }),
    ),
  );
}

describe("the station notice around a restart", () => {
  it("posts the warning, then the apology, as the admin, in words a listener reads", async () => {
    const c = await chat(201);
    expect((await run("before", c.url)).code).toBe(0);
    expect((await run("after", c.url)).code).toBe(0);
    expect(c.got.map((g) => JSON.parse(g.body).text)).toEqual([NOTICES.before, NOTICES.after]);
    expect(c.got.every((g) => g.auth === "Bearer t0ken")).toBe(true);
    for (const t of Object.values(NOTICES)) {
      expect(t).not.toContain("—");
      expect(t.length).toBeLessThanOrEqual(500);
    }
    expect(NOTICES.before).toMatch(/restarts/);
    expect(NOTICES.after).toMatch(/^Sorry/);
  });

  it("a refusal or a chat that is down is a warning (exit 2), never a throw", async () => {
    const c = await chat(401);
    const r = await run("before", c.url);
    expect(r.code).toBe(2);
    expect(r.out).toContain("401");
    expect((await run("before", "http://127.0.0.1:9/x")).code).toBe(2);
    expect((await run("nonsense", c.url)).code).toBe(2);
  });
});
