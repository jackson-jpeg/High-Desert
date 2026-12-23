import { Crumbs } from "@/components/topics/TopicView";
import { breadcrumbJsonLd, jsonLdScript, type Crumb } from "@/lib/shows/jsonld";
import {
  ASKED_LABEL,
  KIND_LABEL,
  WHATS_NEW_FEED_PATH,
  WHATS_NEW_PATH,
  WHATS_NEW_TITLE,
  dayLabel,
  logByDay,
} from "@/lib/whats-new/entries";
import { MarkLogSeen } from "./MarkLogSeen";

/**
 * /whats-new, the Station Log: what changed for listeners, newest first, by
 * day, as server HTML in the show pages' frame (a gray window in Win98, the
 * glass in Night). The words are in src/lib/whats-new/entries.ts.
 */

export const WHATS_NEW_CRUMBS: Crumb[] = [
  { name: "High Desert", path: "/" },
  { name: WHATS_NEW_TITLE, path: WHATS_NEW_PATH },
];

export function WhatsNewView() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(breadcrumbJsonLd(WHATS_NEW_CRUMBS)) }} />
      <MarkLogSeen />
      <Crumbs crumbs={WHATS_NEW_CRUMBS} />
      <article
        className="hd-show-article hd-topic hd-whats-new w98-raised-dark bg-raised-surface p-4 md:p-6"
        data-testid="whats-new"
      >
        <h1 className="hd-show-title w98-font text-hd-h2 text-desktop-gray leading-tight">{WHATS_NEW_TITLE}</h1>
        <p className="hd-topic-intro text-hd-body text-desktop-gray mt-2">
          What&apos;s new on High Desert, newest first. Every change a listener would notice goes in here the day it goes live.{" "}
          <a href={WHATS_NEW_FEED_PATH} className="text-signal-blue underline hd-hit-inline">
            Follow it by RSS
          </a>
          .
        </p>
        {logByDay().map((day) => (
          <section key={day.date} className="mt-5" aria-labelledby={`log-${day.date}`}>
            <h2 id={`log-${day.date}`} className="hd-show-related-title w98-font text-hd-title text-desert-amber mb-1">
              <time dateTime={day.date}>{dayLabel(day.date)}</time>
            </h2>
            <ul className="hd-whats-new-day">
              {day.entries.map((e) => (
                <li key={e.text} className="hd-whats-new-entry flex gap-2 mt-2 text-hd-body text-desktop-gray leading-relaxed" data-kind={e.kind}>
                  <span className={`hd-whats-new-kind hd-whats-new-kind-${e.kind} shrink-0 text-hd-caption font-bold`}>{KIND_LABEL[e.kind]}</span>
                  <span>
                    {e.text}
                    {e.asked && <span className="text-bevel-dark"> {ASKED_LABEL[e.asked]}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </article>
    </>
  );
}
