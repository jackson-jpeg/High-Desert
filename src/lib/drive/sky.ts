/** Night Drive's clock words (docs/night-drive.md). */

/** "2:13 AM" from hours 0 to 23 and minutes. */
export function clockLabel(hour: number, minute: number): string {
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}
