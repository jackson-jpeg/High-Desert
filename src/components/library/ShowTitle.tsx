import { cn } from "@/lib/utils/cn";
import { splitShowTitle } from "@/lib/live/format";

/**
 * A show's title where a phone truncates it (2026-10-11).
 *
 * Every catalog title is "Show - Episode" ("Midnight in the Desert - Alien
 * Experimentation on Humans"), so at 390 px the line read "Midnight in the
 * Desert - Alien Experi…" on every card: the show's name ate the room and the
 * episode, the part that tells two rows apart, was cut. The show goes in a
 * small kicker and the episode gets the line (`splitShowTitle`, the same split
 * the Live studio uses). A title with no " - " is all episode.
 */

/**
 * Two lines on a phone, never three: for a list whose rows grow with their
 * text (not a virtual list, whose rows have a fixed height). One line with an
 * ellipsis on a desktop, as before. 2026-12-25: "Physics and Cosmology with
 * Janna Levin" was cut on Stats' On Air and the Library's Continue listening.
 */
export const TWO_LINES_ON_PHONE =
  "max-md:whitespace-normal max-md:line-clamp-2 max-md:[overflow-wrap:anywhere]";

const KICKER = "text-hd-micro uppercase tracking-wider text-bevel-dark truncate block leading-tight";

/** The show's name as a kicker, or nothing when the title has no show part. */
export function ShowKicker({ title, className }: { title: string; className?: string }) {
  const { show } = splitShowTitle(title);
  if (!show) return null;
  return (
    <span data-show-kicker="" className={cn(KICKER, className)} title={title}>
      {show}
    </span>
  );
}

/** The episode part alone, truncated, with the full title on hover. */
export function ShowEpisode({ title, className, wrap }: { title: string; className?: string; wrap?: boolean }) {
  const { episode } = splitShowTitle(title);
  return (
    <span
      data-show-episode=""
      className={cn("truncate block min-w-0", wrap && TWO_LINES_ON_PHONE, className)}
      title={title}
    >
      {episode}
    </span>
  );
}

/** Kicker over episode. `className` styles the episode line (size, colour, weight). */
export function ShowTitle({
  title,
  className,
  kickerClassName,
  wrapperClassName,
  wrap,
}: {
  title: string;
  className?: string;
  kickerClassName?: string;
  wrapperClassName?: string;
  /** Two lines on a phone (TWO_LINES_ON_PHONE). Never in a virtual list. */
  wrap?: boolean;
}) {
  return (
    <span className={cn("flex flex-col min-w-0", wrapperClassName)}>
      <ShowKicker title={title} className={kickerClassName} />
      <ShowEpisode title={title} className={className} wrap={wrap} />
    </span>
  );
}
