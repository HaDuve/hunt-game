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
