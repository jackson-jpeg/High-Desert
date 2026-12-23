/**
 * Night Drive's switch (docs/night-drive.md). Off: no moon in the player, no
 * screen saver, no Display Properties tab, /drive is a 404 and /api/drive
 * answers 404. It ships off until Jackson taps it on.
 */
export const NIGHT_DRIVE_ON = process.env.NEXT_PUBLIC_NIGHT_DRIVE === "1";
