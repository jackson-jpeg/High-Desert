"use client";

import { useId, useState } from "react";
import { Dialog } from "@/components/win98/Dialog";
import { Button } from "@/components/win98/Button";
import { LOOKS, LOOK_LABELS } from "@/lib/look/look";
import { LookPreview, LOOK_DESCRIPTIONS } from "../LookPreview";
import { useLookChoice } from "../useLookChoice";
import { SavedAudioSetting } from "@/components/settings/SavedAudioSetting";
import { NIGHT_DRIVE_ON } from "@/lib/drive/flag";
import { readSaver, writeSaver, SAVER_WAITS, type SaverPrefs } from "@/lib/drive/saver-prefs";
import { NightDrive } from "@/components/drive/NightDrive";

/**
 * Start > Settings > Display (and View > Display... on the desktop menu bar):
 * Windows 98's Display Properties, with one Appearance tab whose schemes are
 * the site's two looks. OK applies and closes, Cancel closes, Apply applies.
 * Applying sets the cookie and reloads (src/lib/look/choice.ts), so the page
 * comes back rendered in the new look by the server.
 *
 * The scheme list is native radio buttons in a fieldset: arrows move the
 * choice, and a screen reader hears "Scheme, Win98, radio button, 1 of 2".
 *
 * With Night Drive switched on (src/lib/drive/flag.ts) a second tab, Screen
 * Saver, as Windows had it: the drive playing in the little monitor, Night
 * Drive or (None), the minutes to wait, and Preview, which starts it now
 * (docs/night-drive.md). Off until the listener picks it.
 */
export function DisplayProperties({ onClose, onPreviewSaver }: { onClose: () => void; onPreviewSaver?: () => void }) {
  const { current, choice, setChoice, changed: lookChanged, apply: applyLook } = useLookChoice();
  const name = useId();
  const descId = useId();
  const [tab, setTab] = useState<"appearance" | "saver">("appearance");
  const [saved, setSaved] = useState<SaverPrefs>(() => readSaver());
  const [saver, setSaver] = useState<SaverPrefs>(saved);
  const saverChanged = saver.on !== saved.on || saver.wait !== saved.wait;
  const changed = lookChanged || saverChanged;

  const apply = () => {
    if (saverChanged) {
      writeSaver(saver);
      setSaved(saver);
    }
    if (lookChanged) applyLook();
  };
  const ok = () => {
    if (saverChanged) writeSaver(saver);
    if (lookChanged) applyLook();
    else onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Display Properties" width="400px">
      <div className="flex flex-col gap-2 p-2" data-testid="w98-display">
        {NIGHT_DRIVE_ON ? (
          <div className="hd-w98-proptabs flex" role="tablist" aria-label="Display Properties">
            {(["saver", "appearance"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                className="hd-w98-proptab text-hd-12 px-3 py-[3px] min-h-touch md:min-h-0"
                onClick={() => setTab(t)}
                data-testid={`w98-display-tab-${t}`}
              >
                {t === "saver" ? "Screen Saver" : "Appearance"}
              </button>
            ))}
          </div>
        ) : (
          /* One tab, drawn as Windows drew it; not a tablist, as there is nothing to switch to. */
          <div className="hd-w98-proptabs flex">
            <span className="hd-w98-proptab text-hd-12 px-3 py-[3px]">Appearance</span>
          </div>
        )}
        {NIGHT_DRIVE_ON && tab === "saver" && (
          <div className="hd-w98-propsheet flex flex-col gap-3 p-3" role="tabpanel" data-testid="w98-display-saver">
            <div className="hd-w98-monitor mx-auto">
              {saver.on ? (
                <NightDrive mode="preview" className="hd-w98-monitor-screen w-[160px] h-[110px]" />
              ) : (
                <div className="hd-w98-monitor-screen hd-drive-off w-[160px] h-[110px]" />
              )}
            </div>
            <label className="flex items-center gap-2 text-hd-12">
              Screen saver:
              <select
                className="w98-font text-hd-12 min-h-touch md:min-h-0"
                value={saver.on ? "drive" : "none"}
                onChange={(e) => setSaver({ ...saver, on: e.target.value === "drive" })}
                data-testid="w98-display-saver-pick"
              >
                <option value="none">(None)</option>
                <option value="drive">Night Drive</option>
              </select>
            </label>
            <div className="flex items-center gap-2 text-hd-12">
              <label className="flex items-center gap-2">
                Wait:
                <select
                  className="w98-font text-hd-12 min-h-touch md:min-h-0"
                  value={saver.wait}
                  disabled={!saver.on}
                  onChange={(e) => setSaver({ ...saver, wait: Number(e.target.value) })}
                  data-testid="w98-display-saver-wait"
                >
                  {SAVER_WAITS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                minutes of listening
              </label>
              <Button
                variant="dark"
                onClick={() => {
                  if (saverChanged) writeSaver(saver);
                  onPreviewSaver?.();
                }}
                data-testid="w98-display-saver-preview"
              >
                Preview
              </Button>
            </div>
            <p className="text-hd-12">
              Every porch light out there is somebody listening right now. Move the mouse and you are back at the desk.
            </p>
          </div>
        )}
        <div className={tab === "appearance" || !NIGHT_DRIVE_ON ? "hd-w98-propsheet flex flex-col gap-3 p-3" : "hidden"}>
          <div className="hd-w98-monitor mx-auto">
            <LookPreview look={choice} className="hd-w98-monitor-screen w-[160px] h-[110px]" />
          </div>
          <fieldset className="flex flex-col gap-1" aria-describedby={descId}>
            <legend className="text-hd-12 mb-1">
              <span className="underline underline-offset-2">S</span>cheme:
            </legend>
            {LOOKS.map((look) => (
              <label
                key={look}
                className="flex items-center gap-2 text-hd-12 min-h-touch md:min-h-0 py-[2px] cursor-pointer"
              >
                <input
                  type="radio"
                  name={name}
                  value={look}
                  checked={choice === look}
                  onChange={() => setChoice(look)}
                  data-testid={`w98-display-${look}`}
                />
                {LOOK_LABELS[look]}
                {look === current && <span className="text-hd-12 text-bevel-dark">(current)</span>}
              </label>
            ))}
          </fieldset>
          <p id={descId} className="text-hd-12" data-testid="w98-display-desc">
            {LOOK_DESCRIPTIONS[choice]}
          </p>
          <SavedAudioSetting variant="win98" />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="dark" onClick={ok} data-testid="w98-display-ok">
            OK
          </Button>
          <Button variant="dark" onClick={onClose} data-testid="w98-display-cancel">
            Cancel
          </Button>
          <Button variant="dark" onClick={apply} disabled={!changed} data-testid="w98-display-apply">
            Apply
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
