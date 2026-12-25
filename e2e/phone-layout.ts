/**
 * The phone layout audit (e2e/phone-layout.spec.ts), run in the page.
 *
 * It reads the page the way a listener sees it: boxes on screen, the text a
 * control draws against the room it has, what a fixed bar covers. It never
 * asks a component what it meant to draw (docs/disconnected-checks.md).
 *
 * The rules (the lead for Jackson, 2026-12-21, after "looks like shit on
 * mobile"):
 *  - the document never scrolls sideways;
 *  - no visible control reaches past the viewport, or sits on another one;
 *  - no visible control or label has its text cut (scrollWidth over its box),
 *    a search placeholder and a native select's chosen entry included;
 *    `data-truncate-ok` opts a long show title out, and only one that has
 *    been given two lines first;
 *  - every control on a phone is at least 44 x 44 (its own box or the 44 px
 *    `::after` target the app draws for small text actions), a link inside a
 *    sentence included (`hd-hit-inline`);
 *  - nothing fixed sits over the page but the tab bar and the mini player
 *    (a sheet, dialog or menu that is open is the page while it is open);
 *  - nothing on a phone draws a scrollbar that takes room (a desktop
 *    scrollbar, Win98's gray ones).
 */

export interface LayoutProblem {
  rule: "overflow" | "offscreen" | "overlap" | "clipped" | "spaces" | "target" | "fixed-over" | "scrollbar";
  what: string;
  detail: string;
}

export interface AuditOptions {
  /** The phone layout (narrower than 768): the 44 px rule applies. */
  phone: boolean;
  /** A sheet, dialog or menu is open: audit inside it only. */
  scope?: string;
}

/** Runs in the page: `page.evaluate(auditLayout, opts)`. Self-contained. */
export function auditLayout(opts: AuditOptions): LayoutProblem[] {
  const problems: LayoutProblem[] = [];
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const INTERACTIVE =
    'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="tab"], [role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"], [role="switch"], [role="checkbox"], [role="radio"]';
  const ALLOWED_FIXED = '[data-phone-tabbar], .hd-phone-player, [data-testid="mobile-player-expanded"]';

  const name = (el: Element): string => {
    const id = el.getAttribute("data-testid");
    const label = el.getAttribute("aria-label") || (el as HTMLElement).innerText || (el as HTMLInputElement).placeholder || "";
    const tag = el.tagName.toLowerCase();
    return `${tag}${id ? `[${id}]` : ""} "${label.replace(/\s+/g, " ").trim().slice(0, 50)}"`;
  };

  const scopeRoot: Element = (opts.scope && document.querySelector(opts.scope)) || document.body;

  // Seen at all: displayed, not hidden by an ancestor, not transparent.
  const shown = (el: Element): boolean => {
    if (el.closest('[aria-hidden="true"], [inert], .sr-only')) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    for (let n: Element | null = el; n; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) < 0.05) return false;
    }
    return true;
  };

  // The part of an element its scrolling or clipping ancestors leave on screen.
  const visibleRect = (el: Element): DOMRect | null => {
    const r = el.getBoundingClientRect();
    let left = r.left;
    let top = r.top;
    let right = r.right;
    let bottom = r.bottom;
    for (let n = el.parentElement; n && n !== document.documentElement; n = n.parentElement) {
      const cs = getComputedStyle(n);
      const clips = (v: string) => v !== "visible";
      if (clips(cs.overflowX) || clips(cs.overflowY)) {
        const p = n.getBoundingClientRect();
        if (clips(cs.overflowX)) {
          left = Math.max(left, p.left);
          right = Math.min(right, p.right);
        }
        if (clips(cs.overflowY)) {
          top = Math.max(top, p.top);
          bottom = Math.min(bottom, p.bottom);
        }
      }
      if (cs.position === "fixed") break;
    }
    top = Math.max(top, 0);
    bottom = Math.min(bottom, vh);
    if (right - left < 1 || bottom - top < 1) return null;
    return new DOMRect(left, top, right - left, bottom - top);
  };

  const scrollsSideways = (el: Element): boolean => {
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if ((cs.overflowX === "auto" || cs.overflowX === "scroll") && n.scrollWidth > n.clientWidth + 1) return true;
    }
    return false;
  };

  const fixedLayer = (el: Element): Element | null => {
    for (let n: Element | null = el; n; n = n.parentElement) {
      const p = getComputedStyle(n).position;
      if (p === "fixed" || p === "sticky") return n;
    }
    return null;
  };

  // 1. The document never scrolls sideways.
  const docW = document.documentElement.scrollWidth;
  if (docW > vw + 1) problems.push({ rule: "overflow", what: "document", detail: `scrollWidth ${docW} > ${vw}` });

  const controls = [...scopeRoot.querySelectorAll(INTERACTIVE)].filter(shown).filter((el) => {
    // A row of the episode list is a listbox option, its buttons are audited;
    // a disabled control draws but cannot be tapped.
    return !(el as HTMLButtonElement).disabled || el.tagName === "A";
  });

  const rects = new Map<Element, DOMRect>();
  for (const el of controls) {
    const v = visibleRect(el);
    if (v) rects.set(el, v);
  }

  // 2. No control past the viewport.
  for (const [el] of rects) {
    const r = el.getBoundingClientRect();
    if ((r.left < -1 || r.right > vw + 1) && !scrollsSideways(el)) {
      problems.push({ rule: "offscreen", what: name(el), detail: `x ${Math.round(r.left)}..${Math.round(r.right)} of ${vw}` });
    }
  }

  // 3. No control on another (same layer: a fixed bar over a scrolled row is rule 6).
  const list = [...rects.entries()];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const [a, ra] = list[i];
      const [b, rb] = list[j];
      if (a.contains(b) || b.contains(a)) continue;
      if (fixedLayer(a) !== fixedLayer(b)) continue;
      const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (w > 2 && h > 2) {
        problems.push({ rule: "overlap", what: `${name(a)} / ${name(b)}`, detail: `${Math.round(w)}x${Math.round(h)} px` });
      }
    }
  }

  // 4. No clipped text in a control or a label.
  const ctx = document.createElement("canvas").getContext("2d")!;
  const textWidth = (el: Element, text: string, pseudo?: string) => {
    const cs = getComputedStyle(el, pseudo);
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const ls = parseFloat(cs.letterSpacing) || 0;
    return ctx.measureText(text).width + ls * text.length;
  };
  const contentWidth = (el: Element) => {
    const cs = getComputedStyle(el);
    return el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  };
  const truncateOk = (el: Element) => !!el.closest("[data-truncate-ok]");
  const labels = [
    ...controls,
    ...[...scopeRoot.querySelectorAll("label, h1, h2, h3, [role='heading'], th, legend, [data-testid]")].filter(shown),
  ];
  const textEls = new Set<Element>(labels);
  // Any element that cuts its text with an ellipsis says it may clip: hold it.
  for (const el of scopeRoot.querySelectorAll<HTMLElement>("*")) {
    const cs = getComputedStyle(el);
    if (cs.textOverflow === "ellipsis" && shown(el)) textEls.add(el);
  }
  for (const el of textEls) {
    if (truncateOk(el) || !visibleRect(el)) continue;
    const he = el as HTMLElement;
    if (el instanceof HTMLSelectElement) {
      const text = el.selectedOptions[0]?.text ?? "";
      // The caret drawn over the right padding is the select's own.
      const room = contentWidth(el);
      const need = textWidth(el, text);
      if (need > room + 1) problems.push({ rule: "clipped", what: name(el), detail: `"${text}" needs ${Math.round(need)} px, has ${Math.round(room)}` });
      continue;
    }
    if (el instanceof HTMLInputElement && el.placeholder && !el.value) {
      const room = contentWidth(el);
      const need = textWidth(el, el.placeholder, "::placeholder");
      if (need > room + 1) problems.push({ rule: "clipped", what: name(el), detail: `placeholder needs ${Math.round(need)} px, has ${Math.round(room)}` });
      continue;
    }
    const cs = getComputedStyle(he);
    if (cs.overflowX === "auto" || cs.overflowX === "scroll") continue;
    if (he.scrollWidth > he.clientWidth + 1 && he.clientWidth > 0 && (cs.overflowX !== "visible" || cs.textOverflow === "ellipsis")) {
      problems.push({ rule: "clipped", what: name(el), detail: `scrollWidth ${he.scrollWidth} > ${he.clientWidth}` });
    }
  }

  // 4b. No words run together. In a flex or grid box every child is its own
  // item and the spaces at its edges are dropped: Listen<span> to the station</span> now
  // read "Listento the stationnow" (2026-12-25).
  for (const el of textEls) {
    if (!visibleRect(el)) continue;
    const ecs = getComputedStyle(el);
    if (!/flex|grid/.test(ecs.display)) continue;
    // Items stacked in a column are on lines of their own, and a gap between
    // items in a row stands in for the space.
    if (/flex/.test(ecs.display) && /column/.test(ecs.flexDirection)) continue;
    if (parseFloat(ecs.columnGap) > 0) continue;
    // Neighbouring text pieces are one item to the browser ("‹ {prev}" is two
    // in JSX and keeps its space): join them first.
    const kids: string[] = [];
    let lastWasText = false;
    for (const n of el.childNodes) {
      if (n.nodeType === Node.TEXT_NODE) {
        if (lastWasText) kids[kids.length - 1] += n.textContent ?? "";
        else kids.push(n.textContent ?? "");
        lastWasText = true;
      } else if (n instanceof HTMLElement && getComputedStyle(n).display !== "none") {
        kids.push(n.textContent ?? "");
        lastWasText = false;
      }
    }
    for (let i = kids.length - 1; i >= 0; i--) if (!kids[i].trim()) kids.splice(i, 1);
    if (kids.length < 2) continue;
    kids.forEach((t, i) => {
      if ((i > 0 && /^\s/.test(t)) || (i < kids.length - 1 && /\s$/.test(t))) {
        problems.push({ rule: "spaces", what: name(el), detail: `"${(el.textContent ?? "").trim().slice(0, 60)}" reads "${(el as HTMLElement).innerText.trim().slice(0, 60)}"` });
      }
    });
  }

  // 5. 44 x 44 on a phone.
  if (opts.phone) {
    for (const [el] of rects) {
      // A scrub track (the Library's year rail) is one drag surface: a finger
      // slides along it, and its stops are as tall as the screen allows.
      if (el.closest("[data-scrub-track]")) continue;
      // A link inside a sentence counts too (the lead, 2026-12-21: WCAG
      // 2.5.8 exempts it, a thumb does not); it carries `hd-hit-inline`.
      if (el instanceof HTMLInputElement && (el.type === "range" || el.type === "checkbox" || el.type === "radio")) {
        // Judged by their labels or their track's row.
        if (el.closest("label")) continue;
      }
      const r = el.getBoundingClientRect();
      let w = r.width;
      let h = r.height;
      const after = getComputedStyle(el, "::after");
      if (after.content !== "none" && after.position === "absolute") {
        w = Math.max(w, parseFloat(after.width) || 0);
        h = Math.max(h, parseFloat(after.height) || 0);
      }
      if (w < 43.5 || h < 43.5) problems.push({ rule: "target", what: name(el), detail: `${Math.round(w)}x${Math.round(h)}` });
    }
  }

  // 6. Nothing fixed over the page but the tab bar and the mini player.
  if (!opts.scope) {
    const main = document.getElementById("hd-main") ?? document.querySelector("main");
    const mr = main?.getBoundingClientRect();
    if (mr) {
      for (const el of document.body.querySelectorAll<HTMLElement>("*")) {
        const cs = getComputedStyle(el);
        if (cs.position !== "fixed") continue;
        if (!shown(el) || el.closest(ALLOWED_FIXED)) continue;
        // An open sheet or dialog is the page while it is open (and its
        // backdrop with it): the menu states audit inside it.
        if (el.closest("[role='dialog'], [aria-modal='true']")) continue;
        if (el.matches("[aria-hidden='true']") && !el.innerText.trim()) continue;
        // Decoration behind the page (the sky, the starfield) or a skip link.
        if ((parseInt(cs.zIndex, 10) || 0) < 0 || cs.pointerEvents === "none") continue;
        if (el.matches("#app-loading, [role='status'], [aria-live]")) continue;
        const r = el.getBoundingClientRect();
        if (r.width >= vw - 1 && r.height >= vh - 1 && !el.innerText.trim()) continue;
        const w = Math.min(r.right, mr.right) - Math.max(r.left, mr.left);
        const h = Math.min(r.bottom, mr.bottom - (parseFloat(getComputedStyle(main!).paddingBottom) || 0)) - Math.max(r.top, mr.top);
        if (w > 2 && h > 2) problems.push({ rule: "fixed-over", what: name(el), detail: `${Math.round(w)}x${Math.round(h)} over the page` });
      }
    }
  }

  // 7. No scrollbar that takes room on a phone.
  if (opts.phone) {
    if (vw - document.documentElement.clientWidth > 0) problems.push({ rule: "scrollbar", what: "document", detail: `${vw - document.documentElement.clientWidth} px` });
    for (const el of document.body.querySelectorAll<HTMLElement>("*")) {
      if (el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1) continue;
      const cs = getComputedStyle(el);
      if (!/(auto|scroll)/.test(cs.overflowY + cs.overflowX) || !shown(el)) continue;
      const bar = el.offsetWidth - el.clientWidth - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth);
      const barH = el.offsetHeight - el.clientHeight - parseFloat(cs.borderTopWidth) - parseFloat(cs.borderBottomWidth);
      if (bar > 0.5 || barH > 0.5) problems.push({ rule: "scrollbar", what: name(el), detail: `${Math.round(Math.max(bar, barH))} px scrollbar` });
    }
  }

  // One line per problem and element.
  const seen = new Set<string>();
  return problems.filter((p) => {
    const k = `${p.rule}|${p.what}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
