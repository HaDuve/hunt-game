// The title's world (#62): a rainy neon night street with your hooded figure. Pure data, consumed by the world view
// (`View.scene`, set by Game.draw while a cover screen without a run is up). Looks only: the sim clock is not touched.
export const TITLE_SCENE = {
  /** 0..1 how hard it rains (always above 0: the title is a wet night). */
  rain: 0.85,
  /** 0..1 wet ground (puddles, reflections). */
  wet: 1,
  /** Night darkness 0..1 and the hour of day the lights are set for. */
  night: 1,
  hour: 23,
  /** Whose figure stands in the street: you, in your hood. */
  figure: 'you-hooded' as const,
};
export type TitleScene = typeof TITLE_SCENE;
/** Screens drawn over the title scene . */
export const TITLE_SCREENS: readonly string[] = ['title'];
export const sceneFor = (screen: string, started: boolean): TitleScene | undefined => (!started && TITLE_SCREENS.includes(screen) ? TITLE_SCENE : undefined);
/** Where the title's camera puts your crew: `y` on screen and `dx` off the middle, for a street drawn at `tw` points a tile.
 *  Above the logo, clear of it; beside it where the logo starts too high (a phone on its side). Pure. */
export function titleFrame(w: number, h: number, tw: number, logo: { x: number; y: number; w: number } | null): { y: number; dx: number } {
  if (!logo) return { y: h * 0.32, dx: 0 };
  const above = logo.y - tw * 0.7;
  if (above >= tw * 1.1) return { y: Math.min(above, logo.y * 0.66), dx: 0 };
  const right = logo.x + logo.w;
  return { y: h * 0.5, dx: (right + w) / 2 - w / 2 };
}
