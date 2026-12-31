// The colours of the brand: logo, splash and loading screen. The game's own screens take theirs from ui/theme.ts, which reads the
// saved settings; the loading screen is up before those are there, so this file stands alone.
export const BRAND = {
  /** Behind the game itself: the app's root and the page. Same as in app.json and public/index.html. */
  night: '#0b0e15',
  /** The ground of everything, and the hunters' light on a face. Behind the splash and the loading screen: also in app.json and index.html. */
  red: '#ee3a30',
  /** The city, the rain and the searchlights on that red. */
  deep: '#c92a25',
  /** The hunters, coats, every shadow. */
  ink: '#15101c',
  /** Letters, skin, lit windows, the hunters' eyes. */
  bone: '#f8ead2',
  /** Moth: her hair and the lining of her coat. Nothing else is teal. */
  teal: '#17a99f',
  /** Her boots where her coat is red. */
  boots: '#a8221f',
} as const;
