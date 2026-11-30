import { readFileSync } from "node:fs";
import path from "node:path";
import { firstScreenRows, type FirstScreenRow, type SeedRow } from "@/lib/library/first-screen";

/**
 * The Library's first screen for the server (src/lib/library/first-screen.ts),
 * read off disk once per process. Not an `import` of the JSON: the seed is
 * ~2 MB and would be inlined into the bundle (src/lib/shows/load.ts).
 */

let cached: FirstScreenRow[] | null = null;

export function readFirstScreen(root = process.cwd()): FirstScreenRow[] {
  if (cached) return cached;
  try {
    const rows = JSON.parse(readFileSync(path.join(root, "public", "seed", "library.json"), "utf8")) as SeedRow[];
    cached = firstScreenRows(rows);
  } catch (err) {
    // No first screen is the skeleton, as before: never a failed page.
    console.error("[library] could not read the first screen:", err);
    return [];
  }
  return cached;
}
