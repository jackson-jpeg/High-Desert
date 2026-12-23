/** The quiet dot beside a Station Log link while it has news. Not a popup, never moves. */
export function LogDot() {
  return (
    <span className="hd-log-dot" data-testid="log-dot">
      <span className="sr-only"> (new)</span>
    </span>
  );
}
