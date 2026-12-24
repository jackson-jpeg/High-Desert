// @vitest-environment node
import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import { feedXml } from "@/app/whats-new/feed.xml/route";
import { LOG, LOG_LATEST } from "../entries";
import { hasNews } from "../seen";

/**
 * The Station Log's other surfaces: the dot's rule, the RSS feed, and the
 * names people try for a changelog (src/proxy.ts). Mutations whats-new-*.
 */

describe("the dot on the Station Log's links", () => {
  it("shows for a browser that never opened the log, or opened it before the newest day", () => {
    expect(hasNews(null, "2026-12-24")).toBe(true);
    expect(hasNews("2026-12-22", "2026-12-24")).toBe(true);
  });

  it("is gone once the newest day has been seen, and stays gone for an older log", () => {
    expect(hasNews("2026-12-24", "2026-12-24")).toBe(false);
    expect(hasNews("2026-12-25", "2026-12-24")).toBe(false);
    expect(hasNews(LOG_LATEST)).toBe(false);
  });
});

describe("the feed", () => {
  const xml = feedXml();

  it("has one item per entry, each with its own id, newest first", () => {
    const items = xml.match(/<item>/g) ?? [];
    expect(items.length).toBe(LOG.length);
    const guids = [...xml.matchAll(/<guid isPermaLink="false">([^<]+)<\/guid>/g)].map((m) => m[1]);
    expect(new Set(guids).size).toBe(LOG.length);
    expect(guids[0]).toContain(LOG[0].date);
  });

  it("escapes what XML cannot carry", () => {
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    const odd = feedXml([{ date: "2026-12-24", kind: "new", text: "Rock & roll <loud> \"night\"." }]);
    expect(odd).toContain("<description>Rock &amp; roll &lt;loud&gt; &quot;night&quot;.</description>");
    expect(odd).not.toMatch(/&(?!amp;|lt;|gt;|quot;)/);
  });
});

describe("other names for the Station Log", () => {
  for (const path of ["/changelog", "/patch-notes"]) {
    it(`${path} is a permanent redirect to /whats-new`, () => {
      const res = proxy(new NextRequest(`https://highdesert.space${path}`));
      expect(res.status).toBe(308);
      expect(new URL(res.headers.get("location")!).pathname).toBe("/whats-new");
    });
  }
});
