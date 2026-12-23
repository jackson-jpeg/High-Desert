import type { MetadataRoute } from "next";
import { showCatalog } from "@/lib/shows/load";
import { SITE_ORIGIN, guestPath, showPath } from "@/lib/shows/describe";
import { topicCatalog } from "@/lib/topics/load";
import { topicPath } from "@/lib/topics/catalog";
import { showYears, showsYearPath } from "@/lib/shows/archive";
import { pacificDay } from "@/lib/live/schedule";
import { tonightPath, tonightSitemapDays } from "@/lib/tonight/tonight";
import { PRIVACY_EFFECTIVE, PRIVACY_PATH } from "@/lib/privacy/policy";
import { LOG_LATEST, WHATS_NEW_PATH } from "@/lib/whats-new/entries";

/**
 * Every page Google should index: the app's routes, the archive by year
 * (/shows and each year), then every show page,
 * guest page and topic page, the Request Line, and every station day's
 * Tonight page from FIRST_STATION_DAY (docs/show-pages.md). Show, guest and topic
 * entries carry no lastModified: a broadcast from 1997 has none worth
 * claiming, and a date that moves on every build teaches Google to ignore the
 * field. A Tonight page's date is its day.
 *
 * Regenerated hourly, not once per build: a new Tonight day is added every day.
 */
export const revalidate = 3600;

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const base = SITE_ORIGIN;
  const catalog = showCatalog();
  const topics = topicCatalog();

  return [
    {
      url: base,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${base}/library`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${base}/live`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.8,
    },
    {
      url: `${base}/stats`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.5,
    },
    { url: `${base}/shows`, changeFrequency: "monthly", priority: 0.7 },
    ...showYears(catalog).map((y) => ({ url: `${base}${showsYearPath(y.year)}`, priority: 0.6 })),
    ...catalog.shows.map((s) => ({ url: `${base}${showPath(s.slug)}`, priority: 0.6 })),
    ...[...catalog.guests.values()].map((g) => ({ url: `${base}${guestPath(g.slug)}`, priority: 0.5 })),
    { url: `${base}/request-line`, lastModified: now, changeFrequency: "hourly", priority: 0.7 },
    { url: `${base}/topics`, changeFrequency: "monthly", priority: 0.6 },
    // The Station Log: its date is its newest entry's (src/lib/whats-new/entries.ts).
    { url: `${base}${WHATS_NEW_PATH}`, lastModified: new Date(`${LOG_LATEST}T12:00:00Z`), changeFrequency: "weekly", priority: 0.4 },
    // The policy: its date is the day it took effect (src/lib/privacy/policy.ts).
    { url: `${base}${PRIVACY_PATH}`, lastModified: new Date(`${PRIVACY_EFFECTIVE}T00:00:00Z`), changeFrequency: "yearly", priority: 0.2 },
    ...topics.topics.map((t) => ({ url: `${base}${topicPath(t.slug)}`, priority: 0.7 })),
    ...tonightSitemapDays(pacificDay(now.getTime())).map((day, i) => ({
      url: `${base}${tonightPath(day)}`,
      lastModified: new Date(`${day}T12:00:00Z`),
      changeFrequency: i === 0 ? ("daily" as const) : ("never" as const),
      priority: i === 0 ? 0.8 : 0.4,
    })),
  ];
}
