import { ShowShell } from "@/components/shows/ShowShell";

/** The Station Log: the show pages' frame. */
export default function WhatsNewLayout({ children }: { children: React.ReactNode }) {
  return <ShowShell>{children}</ShowShell>;
}
