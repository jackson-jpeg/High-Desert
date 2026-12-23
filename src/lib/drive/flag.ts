/**
 * Night Drive's switch (docs/night-drive.md). On by default from the commit
 * Jackson approves; NEXT_PUBLIC_NIGHT_DRIVE=0 at build time turns it off:
 * no moon in the player, no screen saver, no Display Properties tab, /drive
 * is a 404 and /api/drive answers 404.
 */
export const NIGHT_DRIVE_ON = process.env.NEXT_PUBLIC_NIGHT_DRIVE !== "0";
