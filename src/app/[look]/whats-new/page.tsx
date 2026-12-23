import type { Metadata } from "next";
import { WhatsNewView } from "@/components/whats-new/WhatsNewView";
import { WHATS_NEW_DESCRIPTION, WHATS_NEW_FEED_PATH, WHATS_NEW_PATH, WHATS_NEW_TITLE } from "@/lib/whats-new/entries";
import { SITE_NAME } from "@/lib/shows/describe";

/** /whats-new: the Station Log (src/lib/whats-new/entries.ts). Static. */

const TITLE = `${WHATS_NEW_TITLE}: what's new`;

export const metadata: Metadata = {
  title: TITLE,
  description: WHATS_NEW_DESCRIPTION,
  alternates: {
    canonical: WHATS_NEW_PATH,
    types: { "application/rss+xml": [{ url: WHATS_NEW_FEED_PATH, title: `${SITE_NAME}: ${WHATS_NEW_TITLE}` }] },
  },
  openGraph: {
    type: "website",
    title: TITLE,
    description: WHATS_NEW_DESCRIPTION,
    url: WHATS_NEW_PATH,
    siteName: SITE_NAME,
    locale: "en_US",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "High Desert: the Art Bell radio archive" }],
  },
  twitter: { card: "summary_large_image", title: TITLE, description: WHATS_NEW_DESCRIPTION, images: ["/twitter-image"] },
};

export default function WhatsNewPage() {
  return <WhatsNewView />;
}
