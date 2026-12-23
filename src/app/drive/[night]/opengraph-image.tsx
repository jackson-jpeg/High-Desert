import { ImageResponse } from "next/og";
import { notFound } from "next/navigation";
import { PALETTE } from "@/lib/palette";
import { CARD_CACHE_CONTROL } from "@/components/shows/ShowCard";
import { NightCard } from "@/components/drive/NightCard";
import { NIGHT_DRIVE_ON } from "@/lib/drive/flag";
import { parseNightCode } from "@/lib/drive/share";

/** A shared night's card (docs/night-drive.md), drawn per request from its five numbers. */
export const alt = "A High Desert Night Drive card: how many porch lights were on, and the dare";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ night: string }> }) {
  const { night } = await params;
  const n = NIGHT_DRIVE_ON ? parseNightCode(night) : null;
  if (!n) notFound();
  return new ImageResponse(<NightCard night={n} palette={PALETTE} />, { ...size, headers: { "Cache-Control": CARD_CACHE_CONTROL } });
}
