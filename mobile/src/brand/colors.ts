// The colours of the brand: logo, splash and loading screen. The game's own screens take theirs from ui/theme.ts, which reads the
// saved settings; the loading screen is up before those are there, so this file stands alone.
export const BRAND = {
  /** Behind the splash and the loading screen until the picture is there. Same as in app.json and public/index.html. */
  night: '#0b0e15',
  cream: '#fff1da',
  /** The hunters' red: the searchlights in the V's. */
  red: '#ff2d4f',
  /** Moth: her lit side and her shadow side. */
  cyan: '#35e6ff', teal: '#0f6f88',
  /** The board the letters are cut from, and the line around it. */
  edge: '#4a1738', ink: '#160c26',
  amber: '#ffc847',
} as const;
