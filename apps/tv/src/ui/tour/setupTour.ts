export const setupTourSteps = [
  { id: "watch", title: "Set watch time", body: "Choose how long your little one can watch before a break. Try the + or − buttons." },
  { id: "break", title: "Set break time", body: "Choose how long your little one spends away from the screen." },
  { id: "save", title: "Save your routine", body: "Save your chosen times when you're ready. You can change them later in Parent settings." },
] as const;

export type SetupTourTarget = typeof setupTourSteps[number]["id"];

/** Default to the pilot in development. Release builds opt in via the build environment. */
export function shouldUseTouchTour(isTV: boolean, flag: string | undefined, dev: boolean): boolean {
  return !isTV && (flag === "1" || (flag !== "0" && dev));
}

/** null means finish/skip the overlay, not the timer setup. */
export function moveSetupTour(step: number, direction: -1 | 1): number | null {
  const next = step + direction;
  return next >= 0 && next < setupTourSteps.length ? next : null;
}
