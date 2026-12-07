import type { Metadata } from "next";

/** /sync#HD-...: a sync link lands here (src/services/sync/sync-link.ts). Never indexed. */
export const metadata: Metadata = {
  title: "Sync with Another Device",
  description: "Keep your High Desert library the same on your phone and your computer.",
  alternates: { canonical: "/sync" },
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
