import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createRoot } from "react-dom/client";
import { act } from "react";
import { ShowTitle, TWO_LINES_ON_PHONE } from "../ShowTitle";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const src = (f: string) => readFileSync(path.join(process.cwd(), "src", f), "utf8");

function render(node: React.ReactNode) {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  act(() => root.render(node));
  return el;
}

describe("a long title takes two lines on a phone, never three", () => {
  it("is two lines on a phone and one on a desktop", () => {
    expect(TWO_LINES_ON_PHONE).toContain("max-md:line-clamp-2");
    expect(TWO_LINES_ON_PHONE).toContain("max-md:whitespace-normal");
    expect(TWO_LINES_ON_PHONE).not.toMatch(/(^|\s)(line-clamp|whitespace-normal)/);
  });

  it("ShowTitle wraps only when asked", () => {
    const t = "Coast to Coast AM - Physics and Cosmology with Janna Levin";
    const on = render(<ShowTitle title={t} wrap />).querySelector("[data-show-episode]")!;
    const off = render(<ShowTitle title={t} />).querySelector("[data-show-episode]")!;
    expect(on.className).toContain("max-md:line-clamp-2");
    expect(off.className).not.toContain("line-clamp");
    expect(off.className).toContain("truncate");
  });

  it("Stats' On Air and the Library's Continue listening wrap their titles and the line under them", () => {
    const onAir = src("components/library/OnAir.tsx");
    expect(onAir).toMatch(/<ShowTitle title=\{title\} className="[^"]*" wrap \/>/);
    expect(onAir).toMatch(/cn\("text-hd-micro text-bevel-dark\/85 truncate", TWO_LINES_ON_PHONE\)/);
    const cont = src("components/library/ContinueListening.tsx");
    expect(cont.match(/<ShowTitle [^>]* wrap \/>/g)?.length).toBe(3);
  });

  it("a virtual list's rows keep one line: their height is fixed", () => {
    // TimelineView lays out EpisodeCards at itemHeightFor(); a second line would overlap the next row.
    expect(src("components/library/EpisodeCard.tsx")).not.toMatch(/\bwrap\b \/>|TWO_LINES_ON_PHONE/);
  });
});
