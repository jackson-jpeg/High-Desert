import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Two phone findings from e2e/phone-layout.spec.ts (2026-12-24), held here so
 * they cannot come back between e2e runs. The e2e spec measures them in the
 * page; this holds the classes that make them pass. Mutations phone-wrap-*.
 */
const read = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8");

describe("on a phone, nothing is cut off and every link takes a fingertip", () => {
  it("On Air's second line (date, guest, show) wraps on a phone and is cut only on a desktop", () => {
    const sub = read("src/components/library/OnAir.tsx").match(/<span className="([^"]*)">\{sub\}<\/span>/);
    expect(sub, "On Air's sub line").not.toBeNull();
    const classes = sub![1].split(/\s+/);
    expect(classes).toContain("break-words");
    expect(classes).not.toContain("truncate");
  });

  it("Tonight's 'Hear what is on now' link has a 44 px target", () => {
    const view = read("src/components/tonight/TonightView.tsx");
    const link = view.match(/<Link href="\/live" className=\{(.*?)\}>\s*Hear what is on now/);
    expect(link, "the link").not.toBeNull();
    expect(link![1]).toContain("hd-hit-inline");
  });
});
