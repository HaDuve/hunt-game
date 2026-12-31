// The "Made by Hannes" screen (decision 345): what it says, and the tip jar. Drawn by ui/About.tsx.
//
// THE TIP JAR: three payment links, on the web only. Empty one and nobody sees a tip button anywhere. The links are public, so
// they belong in the code.
//   - Stripe Payment Links (owner, Dec 2026): `https://buy.stripe.com/…`. The sandbox's own (`…/test_…`) take no money and never
//     open the jar. The page says what each tip is in both languages, thanks the player, and nothing comes back to the game.
//   - Each link asks for a fixed amount: 0.99, 3.99 and 9.99 euros (`cents`). Change an amount in both places.
//   - Never in the iOS and Android apps: a tip there has to go through Apple's and Google's own purchases, which needs a native
//     package, products in both stores and new store builds. A link to a payment page can get the app rejected.
import { getLang, t } from '../../../src/survival/i18n';

/** A tip is one of the three needs the player knows from the street. `fill`: how much of its ring it lights. */
export type Tip = { icon: string; name: string; cents: number; fill: number };
export const tips = (): Tip[] => [
  { icon: 'water', name: t('Water'), cents: 99, fill: 1 / 3 },
  { icon: 'food', name: t('Food'), cents: 399, fill: 2 / 3 },
  { icon: 'zzz', name: t('Sleep'), cents: 999, fill: 1 },
];
/** The payment pages, in the order of `tips()`. */
export const TIP_LINKS: readonly string[] = [
  'https://buy.stripe.com/dRm00jcyS45o8UadPy9IQ06',
  'https://buy.stripe.com/14A00jgP8fO63zQaDm9IQ07',
  'https://buy.stripe.com/5kQ6oH1Ue0Tcdaq12M9IQ08',
];

/** Who runs this, with an address: a German site that takes money has to say so. Same person, same address as on his website. */
export const IMPRINT = 'https://nahtlos.ai/de/impressum/';

/** All of them work (a sandbox link takes no money), or there is no jar: a button must never lead nowhere. */
export const jarOpen = (links: readonly string[], os: string) => os === 'web' && links.length === tips().length && links.every((x) => /^https:\/\/(?!\S*\/test_)\S+$/.test(x));

/** 399 → "€3.99", "3,99 €". */
export const price = (cents: number) => (getLang() === 'de' ? `${(cents / 100).toFixed(2).replace('.', ',')} €` : `€${(cents / 100).toFixed(2)}`);

/** What Hannes says, a paragraph each. */
export const story = (): string[] => [
  t('I’m an AI engineer from Bremen, and I love building apps. This game most of all.'),
  t('The idea came from a board game and from manhunt videos, where real people chase each other. My first version was nothing but tiles and turns.'),
  t('Now it’s a whole city. My favourite moment: a hunter walks right past you, because you look like you belong.'),
  t('I work on it almost every day. If a street looks different tomorrow, that was me.'),
];
