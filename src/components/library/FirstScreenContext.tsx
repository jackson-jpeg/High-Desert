"use client";

import { createContext, useContext, useMemo } from "react";
import type { Episode } from "@/db/schema";
import { firstScreenEpisodes, type FirstScreenRow } from "@/lib/library/first-screen";

const FirstScreen = createContext<readonly FirstScreenRow[]>([]);

/** Hands the server's first screen (src/lib/library/first-screen.ts) to the Library page. */
export function FirstScreenProvider({ rows, children }: { rows: readonly FirstScreenRow[]; children?: React.ReactNode }) {
  return <FirstScreen.Provider value={rows}>{children}</FirstScreen.Provider>;
}

/** The first screen as episodes; empty outside the provider. */
export function useFirstScreen(): Episode[] {
  const rows = useContext(FirstScreen);
  return useMemo(() => firstScreenEpisodes(rows), [rows]);
}
