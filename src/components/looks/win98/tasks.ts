import { PHONE_LINES_HREF } from "@/lib/live/phone-lines";
import type { StartIcon } from "./start-menu";

/*
 * The taskbar's task buttons, in a plain module (no "use client"), so the
 * server-rendered pages can draw the same taskbar as the app: the show, year,
 * guest, topic and Tonight pages (src/components/shows/ShowTaskbar.tsx, views
 * plan item 4, "one site"). Taskbar.tsx re-exports them.
 */

/** The windows a taskbar shows as buttons: the three places a listener lives. */
export const TASKS = [
  { label: "Library", path: "/library", icon: "library" },
  { label: "Live", path: "/live", icon: "live" },
  { label: "Stats", path: "/stats", icon: "stats" },
] as const;

/**
 * The Phone Lines, between Live and Stats, opening the Live screen with the
 * lines open (docs/live-qa.md). A phone since 2026-10-12 (Radio's old place);
 * a desktop too since 2026-11-30 (Jackson: visible in the taskbar on every
 * route), where it focuses the call box beside the console.
 */
export const PHONE_LINES_TASK = { label: "Phone Lines", path: PHONE_LINES_HREF, icon: "phone", testId: "phone-lines" } as const;

export type Task = { label: string; path: string; icon: StartIcon; testId?: string };

/** The task buttons: the three places and the Phone Lines, on every screen and route. */
export function tasksFor(): readonly Task[] {
  return [TASKS[0], TASKS[1], PHONE_LINES_TASK, TASKS[2]];
}
