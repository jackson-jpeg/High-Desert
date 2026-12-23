import type { Metadata } from "next";
import { DrivePage } from "@/components/drive/DrivePage";
import { nightDare, nightHeadline, parseNightCode } from "@/lib/drive/share";

/**
 * A shared night (docs/night-drive.md): /drive/<lights>-<hhmm>-<miles>-<night>-<road>.
 * Its own card in the head; the page is the drive on the sharer's road, with the
 * dare over the key. Anything that is not a night code is the plain drive.
 */
export async function generateMetadata({ params }: { params: Promise<{ night: string }> }): Promise<Metadata> {
  const { night } = await params;
  const n = parseNightCode(night);
  if (!n) return { title: "Night Drive", alternates: { canonical: "/drive" } };
  const title = nightHeadline(n);
  const path = `/drive/${night}`;
  return {
    title,
    description: nightDare(n),
    alternates: { canonical: "/drive" },
    robots: { index: false },
    openGraph: { title, description: nightDare(n), url: path, images: [{ url: `${path}/opengraph-image`, width: 1200, height: 630, alt: title }] },
    twitter: { card: "summary_large_image", title, description: nightDare(n), images: [`${path}/twitter-image`] },
  };
}

export default async function Page({ params }: { params: Promise<{ night: string }> }) {
  const { night } = await params;
  const n = parseNightCode(night);
  return <DrivePage shared={n} />;
}
