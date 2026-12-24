import { SITE_NAME, SITE_ORIGIN } from "@/lib/shows/describe";
import {
  KIND_LABEL,
  LOG,
  WHATS_NEW_DESCRIPTION,
  WHATS_NEW_FEED_PATH,
  WHATS_NEW_PATH,
  WHATS_NEW_TITLE,
  entryText,
  type LogEntry,
} from "@/lib/whats-new/entries";

/** The Station Log as RSS 2.0: every entry an item, newest first. Static. */
export const dynamic = "force-static";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function feedXml(log: readonly LogEntry[] = LOG): string {
  const page = `${SITE_ORIGIN}${WHATS_NEW_PATH}`;
  const items = log.map((e, i) => {
    const body = entryText(e);
    // A stable id per entry: its day and its place among that day's entries, counted from the bottom of the file.
    const sameDayAfter = log.slice(i + 1).filter((x) => x.date === e.date).length;
    return [
      "    <item>",
      `      <title>${esc(`${KIND_LABEL[e.kind]}: ${e.text.split(/(?<=[.!?])\s/)[0]}`)}</title>`,
      `      <description>${esc(body)}</description>`,
      `      <link>${page}#log-${e.date}</link>`,
      `      <guid isPermaLink="false">high-desert-log-${e.date}-${sameDayAfter}</guid>`,
      `      <pubDate>${new Date(`${e.date}T12:00:00Z`).toUTCString()}</pubDate>`,
      "    </item>",
    ].join("\n");
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    `    <title>${esc(`${SITE_NAME}: ${WHATS_NEW_TITLE}`)}</title>`,
    `    <link>${page}</link>`,
    `    <description>${esc(WHATS_NEW_DESCRIPTION)}</description>`,
    "    <language>en-us</language>",
    `    <atom:link href="${SITE_ORIGIN}${WHATS_NEW_FEED_PATH}" rel="self" type="application/rss+xml" />`,
    `    <lastBuildDate>${new Date(`${log[0].date}T12:00:00Z`).toUTCString()}</lastBuildDate>`,
    ...items,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}

export function GET() {
  return new Response(feedXml(), {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
