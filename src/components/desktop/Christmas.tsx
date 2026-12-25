"use client";

import { useChristmas } from "@/hooks/useSeason";
import { JOSHUA, SAUCER, TRAY_TREE, XMAS_FILL } from "@/lib/season/christmas-art";
import { PixelSprite } from "./PixelSprite";

/**
 * Christmas on the high desert (the lead for Jackson, 2026-12-25; the art is
 * the lead's, src/lib/season/christmas-art.ts). 1 December to 1 January by
 * the visitor's own date (`<html data-christmas="on">`, set before first
 * paint by SEASON_SCRIPT). Whole pixels only; nothing blinks: the bulbs
 * breathe as slowly as the stars (5 to 9 s), and nothing moves with reduced
 * motion asked for (seasons.css). The lights are ChristmasLights.tsx (server
 * HTML, no client code: the show pages carry them too).
 */

/**
 * The desert night's scene, still, like Halloween's: a Joshua tree in lights
 * standing at the bottom right, and a saucer in a Santa hat with its four
 * reindeer crossing high on the other side. Behind every window (Win98 only:
 * Night's glass covers its sky).
 */
export function ChristmasScene() {
  if (!useChristmas()) return null;
  return (
    <div className="hd-xmas-scene" aria-hidden="true" data-xmas="scene">
      <PixelSprite sprite={SAUCER} fill={XMAS_FILL} className="hd-xmas-saucer" data-xmas-part="saucer" />
      <PixelSprite sprite={JOSHUA} fill={XMAS_FILL} className="hd-xmas-joshua" data-xmas-part="joshua" />
    </div>
  );
}

/** The tray's tree, 16 px, where Halloween's pumpkin sits. */
export function ChristmasTrayTree({ className, testId }: { className?: string; testId: string }) {
  if (!useChristmas()) return null;
  return <PixelSprite sprite={TRAY_TREE} fill={XMAS_FILL} className={className} title="Merry Christmas" data-testid={testId} />;
}

/**
 * The Joshua tree at 2x (112 x 116) on the right of the player's details
 * panel, the one place every desktop listener sees. The panel gives its words
 * the room (seasons.css, a container query), and at a width with no room the
 * tree is not drawn.
 */
export function ChristmasPanelTree() {
  if (!useChristmas()) return null;
  return <PixelSprite sprite={JOSHUA} fill={XMAS_FILL} className="hd-xmas-panel-tree" data-testid="xmas-panel-tree" />;
}

/**
 * A phone's Live: the Joshua tree at 1x in the station card, at its bottom
 * right beside Favorite and the stars (seasons.css: phones 375 px and wider).
 */
export function ChristmasCardTree() {
  if (!useChristmas()) return null;
  return <PixelSprite sprite={JOSHUA} fill={XMAS_FILL} className="hd-xmas-card-tree" data-testid="xmas-card-tree" />;
}
