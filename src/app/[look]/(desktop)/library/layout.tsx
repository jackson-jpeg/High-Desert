import type { Metadata } from "next";
import { RouteHeading } from "@/components/desktop/RouteHeading";
import { FirstScreenProvider } from "@/components/library/FirstScreenContext";
import { readFirstScreen } from "@/lib/library/first-screen-server";

/*
 * Title is the bare page name: the root layout applies the template
 * "%s | High Desert", so "High Desert — Library" rendered as
 * "High Desert — Library | High Desert".
 *
 * The canonical is set per route. The root layout declares one pointing at the
 * homepage and Next inherits it, so every page was telling Google to drop it in
 * favour of "/" — directly contradicting sitemap.ts, which asks for these exact
 * URLs to be indexed.
 */
export const metadata: Metadata = {
  title: "Library",
  description: "Browse the full Art Bell archive. Search over 1,400 Coast to Coast AM, Dreamland and special episodes by guest, topic, series or air date.",
  alternates: { canonical: "/library" },
};

/*
 * The first screen of the catalog rides with the page, so the list draws at
 * once instead of "Tuning in to the archive…" while IndexedDB answers and, on
 * a first visit, while the seed imports (src/lib/library/first-screen.ts).
 */
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <RouteHeading>Library</RouteHeading>
      <FirstScreenProvider rows={readFirstScreen()}>{children}</FirstScreenProvider>
    </>
  );
}
