import type { Metadata } from "next";
import StatsPage from "../page";

/*
 * The Supporters tab's own URL (2026-12-05): the same Stats page, opened on
 * Supporters (useStatsTab reads the path). The on-air thank-you points here.
 */
export const metadata: Metadata = {
  title: "Supporters",
  description: "The listeners who keep High Desert on the air, on the station's call board, and how to join them.",
  alternates: { canonical: "/stats/supporters" },
};

export default StatsPage;
