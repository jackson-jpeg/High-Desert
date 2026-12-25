import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

// npm run test is the suite in UTC and in Pacific/Auckland (the lead, 2026-12-25): the
// Library dial's day math passed in UTC and read 1997-12-31 for 1998 in Auckland.
const SCRIPT = path.join(process.cwd(), "scripts/test-zones.sh");
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });

function run(failIn: string | null, env: Record<string, string> = {}) {
  const d = mkdtempSync(path.join(tmpdir(), "hd-zones-"));
  dirs.push(d);
  const stub = path.join(d, "vitest");
  writeFileSync(stub, `#!/bin/sh\necho "ran in $TZ: $*" >> "${d}/log"\n${failIn ? `[ "$TZ" = "${failIn}" ] && exit 1\n` : ""}exit 0\n`, { mode: 0o755 });
  const r = spawnSync("bash", [SCRIPT, "src/a.test.ts"], { encoding: "utf8", env: { ...process.env, HD_VITEST: stub, HD_TEST_ZONES: "", ...env } });
  return { code: r.status, out: r.stdout + r.stderr, log: readFileSync(path.join(d, "log"), "utf8") };
}

describe("the suite in two time zones", () => {
  it("npm run test runs it", () => {
    const pkg = JSON.parse(readFileSync(path.join(process.cwd(), "package.json"), "utf8"));
    expect(pkg.scripts.test).toBe("bash scripts/heavy.sh scripts/test-zones.sh");
  });

  it("runs the whole suite in UTC and in Pacific/Auckland, with the same arguments", () => {
    const r = run(null, { HD_TEST_ZONES: "UTC Pacific/Auckland" });
    expect(r.code).toBe(0);
    expect(r.log).toBe("ran in UTC: run src/a.test.ts\nran in Pacific/Auckland: run src/a.test.ts\n");
  });

  it("defaults to those two zones", () => {
    const env = { ...process.env };
    delete env.HD_TEST_ZONES;
    const d = mkdtempSync(path.join(tmpdir(), "hd-zones-"));
    dirs.push(d);
    const stub = path.join(d, "vitest");
    writeFileSync(stub, `#!/bin/sh\necho "$TZ" >> "${d}/log"\n`, { mode: 0o755 });
    const r = spawnSync("bash", [SCRIPT], { encoding: "utf8", env: { ...env, HD_VITEST: stub } });
    expect(r.status).toBe(0);
    expect(readFileSync(path.join(d, "log"), "utf8")).toBe("UTC\nPacific/Auckland\n");
  });

  it("fails when the suite fails in Auckland alone, and says where (control: UTC passed)", () => {
    const r = run("Pacific/Auckland", { HD_TEST_ZONES: "UTC Pacific/Auckland" });
    expect(r.code).toBe(1);
    expect(r.log).toContain("ran in UTC");
    expect(r.out).toContain("failed in: Pacific/Auckland");
  });
});
