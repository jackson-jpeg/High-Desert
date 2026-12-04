"use client";

import { useEffect } from "react";
import { installReceiver } from "@/services/origin-move/receiver";

/** The bare half of the www to bare move: nothing to see, one listener. */
export default function MoveReceiverPage() {
  useEffect(() => installReceiver(), []);
  return null;
}
