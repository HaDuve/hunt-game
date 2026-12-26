// How the HUD writes time left (HUD audit): one format for every countdown, so only the clock has a colon.
/** Game minutes left: 8h, then 45m below one hour, always rounded down. */
export const fmtLeft = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h` : `${Math.max(0, Math.floor(m))}m`);
