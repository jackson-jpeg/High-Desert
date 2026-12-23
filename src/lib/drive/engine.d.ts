/** Night Drive's engine (engine.js): what the page hands it and what it hands back. */

export interface DriveSighting {
  key: string;
  kind: "hover" | "man" | "fire" | "booth" | "moon" | "eyes";
  /** Seconds since it started (a late arrival joins it at the same second). */
  elapsed: number;
  /** The station's show it ties to, named in its caption. */
  onAir?: string;
}

export interface NightDriveOptions {
  /** The fast night (a whole night in two and a half minutes), for a first drive. */
  fast?: boolean;
  lights?: number;
  /** The road's seed; the same seed is the same road. */
  seed?: number;
  /** Start driving at once (the screen saver, the preview). */
  autostart?: boolean;
  reducedMotion?: boolean;
  /** `?hold=1`, `?seed=`, `?n=`, `?ev=`: the mockup's test switches. */
  query?: string;
  now?: () => number;
  nyeMinutes: () => number;
  daylight: () => number;
  clockLabel: () => string;
  sighting?: () => DriveSighting | null;
  soundAllowed?: () => boolean;
  showTitle?: () => string | null;
  onDial?: (lock: number, isShow: boolean) => void;
  onStart?: () => void;
  onFlash?: () => void;
  onSaw?: (key: string) => Promise<number>;
  /** The caption as the car starts; the default says every light is somebody listening. */
  startLine?: (lights: number) => string;
  sawLine: (others: number) => string;
  lightOn: () => string;
  lightOff: () => string;
  cardTag?: string;
  onCard?: (card: HTMLCanvasElement, info: { miles: number; lights: number; seen: { t: string; s: string; n: number }[] }) => void;
  onCardClose?: () => void;
  onRestart?: () => void;
}

export interface NightDrive {
  setPeople(online: number, playing: number): void;
  remoteFlash(): void;
  setDrivers(n: number): void;
  start(): void;
  brights(): void;
  iSaw(): void;
  tune(delta: number): void;
  pull(): void;
  readonly mode: "park" | "key" | "drive" | "pull" | "stop";
  readonly lights: number;
  readonly miles: number;
  readonly seen: { t: string; s: string; n: number }[];
  step(dt: number): void;
  destroy(): void;
}

export function createNightDrive(root: HTMLElement, opts: NightDriveOptions): NightDrive;
