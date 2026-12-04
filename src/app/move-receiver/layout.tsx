import type { Metadata } from "next";

/**
 * Its own root layout, outside the looks (src/app/[look]/layout.tsx): the
 * hidden frame of the www to bare move (src/services/origin-move/) needs none
 * of the app (no boot screen, no service worker, no counters), and must count
 * nothing. Excluded from the look rewrites in next.config.ts, framable only by
 * www (its own CSP there), and disallowed in robots.txt.
 */
export const metadata: Metadata = {
  title: "High Desert",
  robots: { index: false, follow: false },
};

export default function MoveReceiverLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
