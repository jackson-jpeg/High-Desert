/**
 * Strip comments from code that ships to the browser as a string: the inline
 * boot and season scripts and the inline styles (the lead, 2026-12-25: the boot
 * script's comments reached every visitor, and one named the owner). Comments
 * stay in the source; the browser gets the code only.
 *
 * A small tokenizer, not a regex: `//` inside a string ("https://..."), a
 * template literal or a regex literal is code, not a comment.
 */

const REGEX_BEFORE = new Set(["", "(", ",", "=", ":", "[", "!", "&", "|", "?", "{", "}", ";", "+", "-", "*", "%", "<", ">", "~", "^"]);
const REGEX_AFTER_WORDS = /(?:^|[^\w$])(?:return|typeof|instanceof|in|of|new|delete|void|throw|case|do|else)$/;

/** JavaScript without its comments. Newlines a line comment ended are kept. */
export function stripJsComments(src: string): string {
  let out = "";
  let i = 0;
  const n = src.length;
  const lastSignificant = () => {
    const t = out.trimEnd();
    return t.length ? t[t.length - 1] : "";
  };
  while (i < n) {
    const c = src[i];
    const d = src[i + 1];
    if (c === "/" && d === "/") {
      while (i < n && src[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && d === "*") {
      const end = src.indexOf("*/", i + 2);
      i = end < 0 ? n : end + 2;
      // Two tokens a block comment parted stay apart.
      if (out && !/\s$/.test(out)) out += " ";
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      const q = c;
      let j = i + 1;
      while (j < n && src[j] !== q) {
        if (src[j] === "\\") j++;
        j++;
      }
      out += src.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (c === "/") {
      const prev = lastSignificant();
      if (REGEX_BEFORE.has(prev) || REGEX_AFTER_WORDS.test(out.trimEnd())) {
        let j = i + 1;
        let inClass = false;
        while (j < n) {
          const ch = src[j];
          if (ch === "\\") { j += 2; continue; }
          if (ch === "[") inClass = true;
          else if (ch === "]") inClass = false;
          else if (ch === "/" && !inClass) break;
          else if (ch === "\n") break;
          j++;
        }
        out += src.slice(i, j + 1);
        i = j + 1;
        continue;
      }
    }
    out += c;
    i++;
  }
  // Lines left empty by a removed comment go.
  return out.replace(/[ \t]+$/gm, "").replace(/\n{2,}/g, "\n");
}

/** CSS without its comments. Strings are kept whole. */
export function stripCssComments(src: string): string {
  let out = "";
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      i = end < 0 ? n : end + 2;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && src[j] !== c) {
        if (src[j] === "\\") j++;
        j++;
      }
      out += src.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}
