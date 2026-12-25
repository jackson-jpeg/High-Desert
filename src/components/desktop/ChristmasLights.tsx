import { spriteRuns } from "@/lib/season/pixel-art";
import { LIGHTS, XMAS_FILL } from "@/lib/season/christmas-art";

/**
 * Christmas's string of lights (the lead for Jackson, 2026-12-25; the art is
 * the lead's, src/lib/season/christmas-art.ts). No client code, so the show
 * pages' server HTML carries it too. `id` names its patterns: one per frame.
 */

/** The bulbs by colour: each colour breathes on its own clock. The wire and the glints hold still. */
const LIGHT_LAYERS: readonly { key: string; chars: string }[] = [
  { key: "still", chars: "wH" },
  { key: "red", chars: "Rr" },
  { key: "gold", chars: "Yy" },
  { key: "green", chars: "Gg" },
  { key: "blue", chars: "Bb" },
];

/** The sprite's runs whose character is one of `chars`. */
export function layerRuns(chars: string) {
  return spriteRuns(LIGHTS).filter(([, , , c]) => chars.includes(c));
}

/**
 * The string of lights: its own 16 px strip in the layout, under the menu bar
 * on a desktop and at the top of a phone under the safe area, on the desert
 * sky's dark. Always in the server HTML and shown by CSS alone
 * (html[data-christmas]), so it takes its space before first paint and never
 * moves a word after. Tiled from the 64 x 8 repeat at 2x. Never a tap.
 */
export function ChristmasLights({ className, id }: { className?: string; id: string }) {
  return (
    <div className={["hd-xmas-lights", className].filter(Boolean).join(" ")} aria-hidden="true" data-xmas="lights">
      <svg width="100%" height="16" shapeRendering="crispEdges">
        <defs>
          {LIGHT_LAYERS.map((l) => (
            <pattern key={l.key} id={`hd-xmas-${l.key}-${id}`} width="64" height="8" patternUnits="userSpaceOnUse" patternTransform="scale(2)">
              {layerRuns(l.chars).map(([x, y, w, c]) => (
                <rect key={`${x}-${y}`} x={x} y={y} width={w} height={1} fill={XMAS_FILL[c]} />
              ))}
            </pattern>
          ))}
        </defs>
        {LIGHT_LAYERS.map((l) => (
          <rect key={l.key} className={`hd-xmas-bulbs-${l.key}`} width="100%" height="16" fill={`url(#hd-xmas-${l.key}-${id})`} />
        ))}
      </svg>
    </div>
  );
}

