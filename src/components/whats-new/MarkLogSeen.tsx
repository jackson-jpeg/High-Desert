"use client";

import { useEffect } from "react";
import { markLogSeen } from "@/lib/whats-new/seen";

/** Opening the Station Log clears the dot on its menu links. Draws nothing. */
export function MarkLogSeen() {
  useEffect(() => {
    markLogSeen();
  }, []);
  return null;
}
