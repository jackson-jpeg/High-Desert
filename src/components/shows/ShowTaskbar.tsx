import Link from "next/link";
import { Win98Icon } from "@/components/looks/win98/Win98Icon";
import type { StartIcon } from "@/components/looks/win98/start-menu";
import { tasksFor } from "@/components/looks/win98/tasks";
import { PHONE_LINES_HREF } from "@/lib/live/phone-lines";
import { REQUEST_LINE_LABEL, REQUEST_LINE_PATH } from "@/lib/live/request-line";
import { DISPLAY_HREF, MORE_HREF } from "@/lib/look/more-intent";

/**
 * One site (views plan item 4, Jackson 2026-11-30): the server-rendered pages
 * (show, year, guest, topic, Tonight, the Request Line, privacy) open inside
 * the same Win98 desktop and taskbar as the app, instead of under a menu bar
 * of their own. Server HTML, no script, so the pages stay what they were for
 * search engines and for a reader with JavaScript off:
 *
 * - the task buttons are the app's own (`tasksFor()`), as links;
 * - Start is a `<details>` menu, which opens and closes with no JavaScript,
 *   listing the places these pages link to.
 *
 * Only Win98 draws it (look-win98.css); everywhere else it is display: none
 * and the page keeps its header (show-pages.css). The tray's clock and
 * listener count need the app, so this bar has no tray.
 */

export interface StartLink {
  label: string;
  href: string;
  icon: StartIcon;
}

/** Start's entries on a server page: the places these pages link to. */
export const SHOW_START_LINKS: readonly StartLink[] = [
  { label: "Live", href: "/live", icon: "live" },
  { label: "Library", href: "/library", icon: "library" },
  { label: "Phone Lines", href: PHONE_LINES_HREF, icon: "phone" },
  { label: REQUEST_LINE_LABEL, href: REQUEST_LINE_PATH, icon: "request" },
  { label: "Tonight", href: "/tonight", icon: "dial" },
  { label: "Every show, by year", href: "/shows", icon: "search" },
  { label: "Topics", href: "/topics", icon: "help" },
  { label: "Stats", href: "/stats", icon: "stats" },
];

/**
 * More on a phone (2026-12-21, the lead): a phone has no Start, so like every
 * other page a show page's tab bar ends in More. A <details> sheet, no script:
 * the places the tabs do not have, then Display and the app's own More (its
 * Settings, Help, Run... and the rest), handed over with `?more=`.
 */
export const SHOW_MORE_LINKS: readonly StartLink[] = [
  { label: REQUEST_LINE_LABEL, href: REQUEST_LINE_PATH, icon: "request" },
  { label: "Tonight", href: "/tonight", icon: "dial" },
  { label: "Every show, by year", href: "/shows", icon: "search" },
  { label: "Topics", href: "/topics", icon: "help" },
  { label: "Display...", href: DISPLAY_HREF, icon: "display" },
  { label: "Settings, Help and more", href: MORE_HREF, icon: "settings" },
];

export function ShowTaskbar() {
  return (
    <nav aria-label="Taskbar" className="hd-show-taskbar" data-testid="show-taskbar" data-phone-tabbar="">
      <div className="hd-w98-taskbar relative flex items-center gap-[3px] w98-font h-[calc(var(--hd-phone-bar)-1px)] md:h-[30px] px-[2px]">
        <details className="hd-show-start flex-shrink-0">
          <summary
            data-testid="show-start"
            className="hd-w98-start-button w98-raised-dark bg-raised-surface flex items-center gap-1 font-bold cursor-pointer min-h-touch px-2 text-hd-body md:min-h-0 md:h-[24px] md:px-[6px] md:text-hd-12"
          >
            <Win98Icon name="start" size={16} />
            Start
          </summary>
          <ul className="hd-show-start-menu" data-testid="show-start-menu">
            {SHOW_START_LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="hd-show-start-item hd-w98-menu-item flex items-center gap-2 min-h-touch md:min-h-0 px-2 py-1">
                  <Win98Icon name={l.icon} size={16} className="flex-shrink-0" />
                  <span>{l.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </details>

        <span className="hd-w98-taskbar-divider" aria-hidden="true" />

        <div className="flex items-center gap-[3px] flex-1 min-w-0" role="group" aria-label="Places">
          {tasksFor().map((t) => (
            <Link
              key={t.path}
              href={t.path}
              data-testid={`show-task-${t.testId ?? t.label.toLowerCase()}`}
              className="hd-w98-task w98-raised-dark bg-raised-surface flex items-center min-w-0 min-h-touch flex-auto flex-col justify-center gap-[1px] px-1 text-hd-micro leading-none whitespace-nowrap md:min-h-0 md:flex-none md:flex-row md:justify-start md:gap-1 md:h-[24px] md:w-[150px] md:px-[6px] md:text-hd-12"
            >
              <Win98Icon name={t.icon} size={16} className="flex-shrink-0" />
              <span className="md:truncate">{t.label}</span>
            </Link>
          ))}
          <details className="hd-show-more flex-auto min-w-0" data-testid="show-more">
            <summary
              data-testid="show-more-tab"
              aria-label="More options"
              className="hd-w98-task w98-raised-dark bg-raised-surface flex items-center min-w-0 min-h-touch flex-col justify-center gap-[1px] px-1 text-hd-micro leading-none whitespace-nowrap cursor-pointer"
            >
              <Win98Icon name="start" size={16} className="flex-shrink-0" />
              <span>More</span>
            </summary>
            <ul className="hd-show-more-sheet" data-testid="show-more-sheet" aria-label="More">
              {SHOW_MORE_LINKS.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="hd-show-start-item hd-w98-menu-item flex items-center gap-2 min-h-touch px-3 py-1">
                    <Win98Icon name={l.icon} size={16} className="flex-shrink-0" />
                    <span>{l.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        </div>
      </div>
    </nav>
  );
}
