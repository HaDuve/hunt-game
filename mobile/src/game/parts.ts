// What people in an outfit are seen doing, where and when, in words (street.ts PARTS): one line for each thing they do. The how-to-play
// guide and the card of your own outfit both read it here, so they always say the same.
import { PARTS, type PartAct, type PartPlace } from '../../../src/survival/street';
import { t } from '../../../src/survival/i18n';

const ICON: Record<PartAct, string> = { cup: '☕', phone: 'phone', sweep: '🧹', photo: '📷', sit: 'bench' };
/** The part of the day some hours are, in words: do they hold the morning, the midday and the evening? */
function dayPart(hours: readonly (readonly [number, number])[]): string {
  const has = (h: number) => (hours.some(([a, b]) => h >= a && h < b) ? 1 : 0);
  return ({
    '100': t('in the morning'), '010': t('around midday'), '001': t('in the evening'), '110': t('until the afternoon'), '011': t('from midday'), '101': t('morning and evening'), '111': t('all day'),
  } as Record<string, string>)[`${has(9)}${has(14)}${has(18)}`] ?? '';
}
export function partLines(look: string): { icon: string; text: string }[] {
  const act: Record<PartAct, string> = { cup: t('Drink something'), phone: t('Stand on the phone'), sweep: t('Sweep'), photo: t('Take photos'), sit: t('Take a seat') };
  const place: Record<PartPlace, string> = { cafe: t('at a café'), work: t('by an office'), sidewalk: t('on a sidewalk'), park: t('in a park'), bench: t('on a bench') };
  const lines = new Map<string, { act: PartAct; when: string; where: string[] }>();
  for (const p of PARTS.filter((x) => x.look === look)) {
    const when = dayPart(p.hours), key = `${p.act}|${when}`;
    lines.set(key, { act: p.act, when, where: [...(lines.get(key)?.where ?? []), place[p.place]] });
  }
  return [...lines.values()].map((x) => ({ icon: ICON[x.act], text: `${act[x.act]} ${x.where.join(' / ')}, ${x.when}` }));
}
