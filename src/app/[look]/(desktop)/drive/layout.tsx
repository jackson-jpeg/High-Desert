import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RouteHeading } from "@/components/desktop/RouteHeading";
import { NIGHT_DRIVE_ON } from "@/lib/drive/flag";

export const metadata: Metadata = {
  title: "Night Drive",
  description:
    "A night drive through the high desert with Art Bell on the radio. Every porch light out there is a real person listening right now.",
  alternates: { canonical: "/drive" },
  robots: { index: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  if (!NIGHT_DRIVE_ON) notFound();
  return (
    <>
      <RouteHeading>Night Drive</RouteHeading>
      {children}
    </>
  );
}
