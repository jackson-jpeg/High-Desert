import { pool } from "./pool";
import type { UsageDevice, UsageRoute } from "@/lib/usage/vocab";

/** What a listener sent (scripts/schema.sql `feedback`): the words, where from, and nothing about who. */
export interface FeedbackRow {
  body: string;
  route: UsageRoute | null;
  look: "win98" | "night" | null;
  device: UsageDevice | null;
}

export const FEEDBACK_MAX = 1000;
const KEEP_DAYS = 365;

export async function recordFeedback(f: FeedbackRow): Promise<void> {
  const db = pool();
  await db.query("INSERT INTO feedback (body, route, look, device) VALUES ($1, $2, $3, $4)", [f.body, f.route, f.look, f.device]);
  await db.query("DELETE FROM feedback WHERE at < now() - make_interval(days => $1)", [KEEP_DAYS]);
}
