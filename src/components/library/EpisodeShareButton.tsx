"use client";

import { useEffect, useRef, useState } from "react";
import type { Episode } from "@/db/schema";
import { toast } from "@/stores/toast-store";
import { shareText as buildShareText, shareUrl } from "@/lib/library/episode-detail";
import { episodeTitle } from "@/lib/library/display-title";
import { useShowSlug } from "@/hooks/useShowSlug";
import { showShareUrl } from "@/lib/shows/share";

const linkClass = "text-hd-body md:text-hd-caption text-bevel-dark/85 hover:text-desktop-gray active:text-desktop-gray cursor-pointer transition-colors-fast min-h-touch min-w-touch md:min-h-0 md:min-w-0 flex items-center justify-center md:justify-start";
const menuItemClass = "w-full text-left px-3 py-3 md:px-2 md:py-1.5 text-hd-title md:text-hd-caption text-desktop-gray/85 hover:bg-title-bar-blue/20 active:bg-title-bar-blue/20 cursor-pointer transition-colors-fast";

/**
 * Copy a link that resolves in anyone's browser, or hand it to the Web Share
 * sheet. A catalog show shares its own page, `/show/<slug>`, whose card names
 * the show (docs/show-pages.md, "Sharing"). Anything else, or a show whose
 * slug has not arrived yet, shares the library link (`?ep=<key>`), which
 * still opens it: links already out in the world keep working.
 */
export function shareHref(origin: string, episode: Episode, slug: string | null | undefined): string {
  return slug ? showShareUrl(origin, slug) : shareUrl(origin, episode);
}

export function EpisodeShareButton({ episode }: { episode: Episode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [menuOpen]);

  const slug = useShowSlug(episode);
  const url = typeof window !== "undefined" ? shareHref(window.location.origin, episode, slug) : "";
  const shareText = buildShareText(episode);

  const copyLink = () => {
    navigator.clipboard.writeText(url).then(() => toast.success("Link copied")).catch(() => toast.info(url));
    setMenuOpen(false);
  };

  const webShare = async () => {
    try {
      await navigator.share({ title: episodeTitle(episode), text: shareText, url });
    } catch { /* user cancelled */ }
    setMenuOpen(false);
  };

  const hasWebShare = typeof navigator !== "undefined" && !!navigator.share;

  if (!hasWebShare) {
    // No Web Share API — just copy link directly
    return (
      <button onClick={copyLink} className={linkClass}>
        Share
      </button>
    );
  }

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setMenuOpen(!menuOpen)} className={linkClass}>
        Share
      </button>
      {menuOpen && (
        <div className="absolute bottom-full mb-1 left-0 w98-raised-dark bg-raised-surface z-30 min-w-[120px] shadow-lg">
          <button onClick={copyLink} className={menuItemClass}>
            Copy Link
          </button>
          <button onClick={webShare} className={menuItemClass}>
            Share...
          </button>
        </div>
      )}
    </div>
  );
}
