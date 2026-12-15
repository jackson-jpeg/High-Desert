import { PIXEL_FILL, spriteRuns, type Sprite } from "@/lib/season/pixel-art";

/**
 * A pixel-art sprite (src/lib/season/pixel-art.ts) as crisp SVG: one rect
 * per run of a colour, no smoothing, sized by CSS so it scales in whole
 * looks without blurring. `fill` maps each character to a colour; the
 * season scene's by default, the supporters' badges their own
 * (src/lib/support/badge-art.ts).
 */
export function PixelSprite({ sprite, className, title, fill = PIXEL_FILL, ...rest }: { sprite: Sprite; className?: string; title?: string; fill?: Readonly<Record<string, string>> } & Record<`data-${string}`, string>) {
  const w = Math.max(...sprite.map((r) => r.length));
  const h = sprite.length;
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      shapeRendering="crispEdges"
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      {...rest}
    >
      {spriteRuns(sprite).map(([x, y, width, c]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={width} height={1} fill={fill[c]} />
      ))}
    </svg>
  );
}
