/** The picker uses measured content width, not screen width, so cards fit after
 * safe-area padding and folding/resizing. All sizes are logical pixels. */
export function pickerGridLayout(contentWidth: number, touch: boolean) {
  const width = Math.max(1, Math.floor(contentWidth));
  const gap = touch ? (width < 600 ? 10 : 14) : Math.max(14, Math.min(24, Math.round(width * 0.014)));
  const columns = touch ? width < 280 ? 1 : width < 580 ? 2 : width < 930 ? 3 : 4 : width < 720 ? 3 : 4;
  return { columns, gap, cardWidth: Math.max(1, Math.floor((width - gap * (columns - 1)) / columns)) };
}

/** Bundled picks remain a last-resort option, never a separate category or
 * a substitute for the stated ranking. Only show them under Popular when
 * there are no verified results after the initial request has settled. Keep them
 * visible during retries to avoid moving the grid out from under the user. */
export function showStarterPicks(tab: string, initialLoading: boolean, videoCount: number): boolean {
  return tab === "popular" && !initialLoading && videoCount === 0;
}
