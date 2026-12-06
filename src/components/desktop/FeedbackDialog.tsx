"use client";

import { useEffect, useState } from "react";
import { Dialog, Button } from "@/components/win98";
import { useLook } from "@/hooks/useLook";
import { useIsMobile } from "@/hooks/useMediaQuery";
import { useAppPathname } from "@/hooks/useAppPathname";
import { routeOf } from "@/lib/usage/vocab";

/**
 * "Send feedback" (2026-12-06, the call-in lines asked for a small feedback
 * link). A few lines to the people who run the station, kept on our own
 * server (`POST /api/feedback`), never mailed anywhere and never shown on the
 * site. Opened from Help (desktop), More (phone) and About (every look).
 */

const openers = new Set<() => void>();

export function openFeedback(): void {
  for (const fn of openers) fn();
}

export const FEEDBACK_THANKS = "Thanks. It went straight to the people who run the station.";
export const FEEDBACK_FAILED = "That did not go through. Try again in a minute.";

type State = "idle" | "sending" | "sent" | "failed";

/** Mounted once by the shell; draws the dialog when someone opens it. */
export function FeedbackHost() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const fn = () => setOpen(true);
    openers.add(fn);
    return () => {
      openers.delete(fn);
    };
  }, []);
  if (!open) return null;
  return <FeedbackDialog onClose={() => setOpen(false)} />;
}

function FeedbackDialog({ onClose }: { onClose: () => void }) {
  const look = useLook();
  const phone = useIsMobile();
  const route = routeOf(useAppPathname());
  const [text, setText] = useState("");
  const [state, setState] = useState<State>("idle");

  const send = async () => {
    const body = text.trim();
    if (!body || state === "sending") return;
    setState("sending");
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body, route, look, device: phone ? "phone" : "desktop" }),
      });
      setState(res.ok ? "sent" : "failed");
    } catch {
      setState("failed");
    }
  };

  return (
    <Dialog open onClose={onClose} title="Send Feedback" width="420px">
      <div className="p-4 flex flex-col gap-3 bg-midnight/90" data-testid="feedback">
        {state === "sent" ? (
          <>
            <p className="text-hd-body text-desktop-gray" data-testid="feedback-sent">
              {FEEDBACK_THANKS}
            </p>
            <div className="flex justify-end">
              <Button onClick={onClose}>Close</Button>
            </div>
          </>
        ) : (
          <>
            <label htmlFor="hd-feedback" className="text-hd-body text-desktop-gray">
              Something wrong, something you would like, or a show we should know about?
            </label>
            <textarea
              id="hd-feedback"
              data-testid="feedback-text"
              value={text}
              maxLength={1000}
              rows={5}
              onChange={(e) => setText(e.target.value)}
              className="w98-inset-dark bg-inset-well text-desktop-gray text-hd-body p-2 resize-y min-h-[120px]"
            />
            <p className="text-hd-caption text-bevel-dark">
              Only your words, the page you sent them from and your look are kept. No name, no address.
              {" "}
              {text.length}/1000
            </p>
            {state === "failed" && (
              <p className="text-hd-caption text-desert-amber" role="alert">
                {FEEDBACK_FAILED}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button onClick={onClose}>Cancel</Button>
              <Button onClick={send} disabled={!text.trim() || state === "sending"} data-testid="feedback-send">
                {state === "sending" ? "Sending…" : "Send"}
              </Button>
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}
