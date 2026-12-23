import type { SharedNight } from "@/lib/drive/share";
import { nightDare, nightHeadline } from "@/lib/drive/share";
import { lcg } from "@/lib/drive/seeded";
import type { PALETTE } from "@/lib/palette";

/**
 * A shared night's card (docs/night-drive.md), 1200 x 630 for next/og: the
 * desert at night with one porch light per person who was there, the line,
 * the dare and the site's name. No stylesheet in next/og, so colours come in
 * as concrete strings from PALETTE.
 */
export function NightCard({ night, palette }: { night: SharedNight; palette: typeof PALETTE }) {
  const r = lcg(night.road * 31 + night.lights);
  const shown = Math.min(night.lights, 160);
  const lights = Array.from({ length: shown }, () => ({ x: Math.round(r() * 1180) + 10, y: 360 + Math.round(Math.pow(r(), 1.8) * 120), s: r() < 0.2 ? 7 : 4 }));
  const stars = Array.from({ length: 90 }, () => ({ x: Math.round(r() * 1200), y: Math.round(Math.pow(r(), 1.3) * 320), s: r() < 0.1 ? 3 : 2 }));
  return (
    <div style={{ width: 1200, height: 630, display: "flex", position: "relative", background: palette.desertZenith, fontFamily: "monospace" }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: 1200, height: 420, display: "flex", background: `linear-gradient(${palette.desertZenith}, ${palette.desertSky} 60%, ${palette.desertHorizon})` }} />
      {stars.map((s, i) => (
        <div key={`s${i}`} style={{ position: "absolute", left: s.x, top: s.y, width: s.s, height: s.s, background: palette.desertStar, opacity: 0.7, display: "flex" }} />
      ))}
      <div style={{ position: "absolute", left: 960, top: 70, width: 70, height: 70, borderRadius: 35, background: palette.desertMoon, boxShadow: `0 0 60px ${palette.desertMoon}`, display: "flex" }} />
      <div style={{ position: "absolute", left: 0, top: 350, width: 1200, height: 280, background: palette.driveGround, display: "flex" }} />
      {lights.map((l, i) => (
        <div key={`l${i}`} style={{ position: "absolute", left: l.x, top: l.y, width: l.s, height: l.s, background: palette.drivePorch, boxShadow: `0 0 ${l.s * 3}px ${palette.drivePorch}`, display: "flex" }} />
      ))}
      <div style={{ position: "absolute", left: 470, top: 352, width: 260, height: 278, display: "flex", background: palette.driveRoad, clipPath: "polygon(48% 0, 52% 0, 100% 100%, 0 100%)" }} />
      <div style={{ position: "absolute", left: 60, top: 60, width: 800, display: "flex", flexDirection: "column", color: palette.desertStar }}>
        <div style={{ fontSize: 54, lineHeight: 1.08, display: "flex" }}>{nightHeadline(night)}</div>
        <div style={{ fontSize: 30, lineHeight: 1.25, marginTop: 18, color: palette.driveLcd, display: "flex" }}>{nightDare(night)}</div>
      </div>
      <div style={{ position: "absolute", left: 60, bottom: 40, fontSize: 34, color: palette.driveLcd, display: "flex" }}>highdesert.space</div>
      <div style={{ position: "absolute", right: 60, bottom: 40, fontSize: 28, color: palette.desertStar, opacity: 0.8, display: "flex" }}>Night Drive</div>
    </div>
  );
}
