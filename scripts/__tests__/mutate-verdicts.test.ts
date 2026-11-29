// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { execFile } from "node:child_process";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
// @ts-expect-error plain ESM script
import { keyer, closureOf, loadVerdicts, keptVerdict, recordVerdict, pruneVerdicts, saveVerdicts, VERDICTS_VERSION } from "../lib/verdicts.mjs";
// @ts-expect-error plain ESM script
import { MUTATIONS, RUN_ALL_WHEN_CHANGED } from "../mutate-check.mjs";

/**
 * The nightly run's kept verdicts (scripts/lib/verdicts.mjs, 2026-11-29). A
 * key must move when any byte the test can see moves (the target, the test,
 * anything the test imports, what every test runs on) and must not move for
 * anything else; only red is reused across runs, and not past keepDays.
 */

let root: string;
const m = { id: "m-one", test: "t/one.test.ts", file: "src/a.ts", find: "x", replace: "y" };

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "hd-verdicts-"));
  await mkdir(path.join(root, "t"), { recursive: true });
  await mkdir(path.join(root, "src/lib"), { recursive: true });
  await writeFile(path.join(root, "t/one.test.ts"), 'import { a } from "../src/a";\nimport { h } from "@/lib/helper";\n');
  await writeFile(path.join(root, "src/a.ts"), "export const a = 1;\n");
  await writeFile(path.join(root, "src/lib/helper.ts"), 'import "./deep";\nexport const h = 1;\n');
  await writeFile(path.join(root, "src/lib/deep.ts"), "export {};\n");
  await writeFile(path.join(root, "src/unrelated.ts"), "export const u = 1;\n");
  await writeFile(path.join(root, "package-lock.json"), '{"v":1}');
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const keyNow = () => keyer(root, ["package-lock.json"])(m);

describe("the key", () => {
  it("covers the test's whole import closure, relative and @/", () => {
    expect(closureOf("t/one.test.ts", root)).toEqual(["src/a.ts", "src/lib/deep.ts", "src/lib/helper.ts", "t/one.test.ts"]);
  });

  it("is the same for the same bytes, and ignores a file the test cannot reach", async () => {
    const before = keyNow();
    expect(keyNow()).toBe(before);
    await writeFile(path.join(root, "src/unrelated.ts"), "export const u = 2;\n");
    expect(keyNow()).toBe(before);
  });

  it.each([
    ["the target", "src/a.ts"],
    ["the test", "t/one.test.ts"],
    ["a file two imports away", "src/lib/deep.ts"],
    ["the lockfile every test runs on", "package-lock.json"],
  ])("moves when %s changes", async (_what, file) => {
    const before = keyNow();
    await writeFile(path.join(root, file), "// changed\n" + (await readFile(path.join(root, file), "utf8")));
    expect(keyNow()).not.toBe(before);
  });

  it("moves when the entry itself is edited", () => {
    const k = keyer(root, ["package-lock.json"]);
    expect(k({ ...m, replace: "z" })).not.toBe(k(m));
  });

  it("moves when an imported file disappears", async () => {
    const before = keyNow();
    await rm(path.join(root, "src/lib/deep.ts"));
    expect(keyNow()).not.toBe(before);
  });
});

describe("what is kept", () => {
  const now = Date.parse("2026-11-29T12:00:00Z");
  const daysAgo = (d: number) => new Date(now - d * 86_400_000).toISOString();

  it("a red verdict, across runs, until keepDays", () => {
    const store = loadVerdicts(path.join(root, "none.json"));
    recordVerdict(store, "k", { id: "m-one", verdict: "red", at: daysAgo(29), run: "night-1" });
    expect(keptVerdict(store, "k", { now, keepDays: 30, run: "night-2" })?.verdict).toBe("red");
    recordVerdict(store, "k", { id: "m-one", verdict: "red", at: daysAgo(31), run: "night-1" });
    expect(keptVerdict(store, "k", { now, keepDays: 30, run: "night-2" })).toBeNull();
    expect(keptVerdict(store, "other", { now, keepDays: 30, run: "night-2" })).toBeNull();
  });

  it("a survivor only for the run that found it", () => {
    const store = loadVerdicts(path.join(root, "none.json"));
    recordVerdict(store, "k", { id: "m-one", verdict: "GREEN", at: daysAgo(0), run: "night-1" });
    expect(keptVerdict(store, "k", { now, run: "night-1" })?.verdict).toBe("GREEN");
    expect(keptVerdict(store, "k", { now, run: "night-2" })).toBeNull();
    expect(keptVerdict(store, "k", { now, run: null })).toBeNull();
  });

  it("is saved whole and read back; another version or a broken file is an empty store", async () => {
    const file = path.join(root, "v.json");
    const store = loadVerdicts(file);
    recordVerdict(store, "k", { id: "m-one", verdict: "red", at: daysAgo(1) });
    saveVerdicts(file, store);
    expect(loadVerdicts(file).entries.k.verdict).toBe("red");
    await writeFile(file, JSON.stringify({ version: VERDICTS_VERSION + 1, entries: { k: {} } }));
    expect(loadVerdicts(file).entries).toEqual({});
    await writeFile(file, "{half");
    expect(loadVerdicts(file).entries).toEqual({});
  });

  it("prunes keys that are no longer any mutation's", () => {
    const store = loadVerdicts(path.join(root, "none.json"));
    recordVerdict(store, "old", { id: "m-one", verdict: "red" });
    recordVerdict(store, "new", { id: "m-one", verdict: "red" });
    pruneVerdicts(store, ["new"]);
    expect(Object.keys(store.entries)).toEqual(["new"]);
  });
});

describe("mutate-check --verdicts, the real script", () => {
  it("a kept red verdict is reported red without breaking the file or running its test", async () => {
    const repo = path.resolve(__dirname, "../..");
    const target = MUTATIONS.find((x: { id: string }) => x.id === "mutate-write-keeps-mode");
    const key = keyer(repo, RUN_ALL_WHEN_CHANGED)(target);
    const store = loadVerdicts(path.join(root, "none.json"));
    recordVerdict(store, key, { id: target.id, verdict: "red" });
    const file = path.join(root, "verdicts.json");
    saveVerdicts(file, store);
    const out = path.join(root, "out.json");
    const before = await readFile(path.join(repo, target.file), "utf8");
    const env = { ...process.env, PATH: `${path.join(root, "nobin")}:${process.env.PATH}` };
    const stdout = await new Promise<string>((resolve, reject) =>
      execFile(process.execPath, ["scripts/mutate-check.mjs", "--verdicts", file, "--run", "r1", "--limit", "1", "--json", out, "mutate-write-keeps-mode"], { cwd: repo, env }, (err, o) =>
        err ? reject(err) : resolve(o),
      ),
    );
    const doc = JSON.parse(await readFile(out, "utf8"));
    expect(doc).toMatchObject({ total: 1, red: 1, kept: 1, fresh: 0, survived: [] });
    expect(doc.partial).toBeUndefined();
    expect(stdout).toMatch(/0 checked now, 1 kept from earlier/);
    expect(await readFile(path.join(repo, target.file), "utf8")).toBe(before);
  }, 60_000);
});
