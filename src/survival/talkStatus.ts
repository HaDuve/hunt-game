// The conversation status (QA notes, Dec 2026): the strip under someone's name when you talk to them. Players take their
// calculated risks on it, so it is drawn as meters (stage, ♥, patience, mood) and each one has a card that explains what
// moves it. Everything here is read from the conversation rules in sim.ts, so the cards can't drift from the game.
import { CHAT_ANNOY, MOOD_ICON, ODDS, PATIENCE, SNUB_MINUTES, TALK_IDLE, TIERS, mood, tier, type Mood, type Npc, type SimState } from './sim';
import { hasSet, skill } from './rpg';
import { t, localize } from './i18n';

export type TalkStat = 'tier' | 'heart' | 'patience' | 'mood';
/** Left to right, as the strip draws them. */
export const TALK_STATS: TalkStat[] = ['tier', 'heart', 'patience', 'mood'];
/** How close a conversation is to ending: `last` means the next "no" (or an annoyed sigh) ends it. */
export type Danger = 'ok' | 'low' | 'last';
export type TalkStatus = {
  tier: number; tierName: string;
  /** ♥ 0..3 (3 is loyal). */
  heart: number;
  /** Talking only; null for strangers. `endless` for loyal people (they never run out). */
  patience: null | { left: number; max: number; endless: boolean };
  /** Null until you've watched them a moment (or are talking). */
  mood: Mood | null;
  danger: Danger;
  /** Chance a chat lands right now (mood odds plus Easy charm), 0..1; null while the mood is unknown. */
  chat: number | null;
};
/** Same shape as the UI's info card (mobile/src/ui/hint.tsx). */
export type StatCard = { title: string; sub?: string; text?: string; rows?: [string, string][]; tone?: Tone; icon?: string };
/** A colour role the UI maps to its palette. */
export type Tone = 'good' | 'warn' | 'danger' | 'calm' | 'love';

export const MOOD_NAME: Record<Mood, string> = localize({ friendly: 'Friendly', neutral: 'Neutral', busy: 'Busy', tired: 'Tired', suspicious: 'Suspicious', hostile: 'Hostile', loyal: 'Loyal' });
export const MOOD_TONE: Record<Mood, Tone> = { friendly: 'good', loyal: 'love', neutral: 'calm', tired: 'warn', busy: 'warn', suspicious: 'warn', hostile: 'danger' };
/** Why someone is in that mood (the branches of `mood()` in sim.ts). */
const MOOD_WHY: Record<Mood, string> = localize({
  loyal: 'They like you for good (♥3). They will never talk to hunters.',
  hostile: 'They know your face from the alerts, or you pushed them while you were wanted.',
  suspicious: 'They saw you doing something odd, or they inform for the corp.',
  busy: 'At work right now, or still cold after you wore out their patience.',
  tired: 'It is late (22:00 to 6:00). Once you are talking, the hour stops mattering.',
  friendly: 'They like you (♥1 or more).',
  neutral: 'No reason to like you or mind you yet.',
});

const pct = (v: number) => `${Math.round(Math.max(0, Math.min(1, v)) * 100)}%`;
const mins = (m: number) => (m % 60 ? t('{0} min', m) : `${m / 60}\u00a0h`); // never wrap a number from its unit
/** Chance an ask lands at this mood: the mood odds plus Easy charm (only when they'd ever say yes), as in sim.ts. */
export function askOdds(s: SimState, verb: keyof typeof ODDS, m: Mood): number {
  const base = ODDS[verb][m];
  if (verb === 'chat' && hasSet(s, 'talker', 4) && (m === 'friendly' || m === 'neutral')) return 1;
  return Math.min(1, base > 0 ? base + skill(s, 'charm') : 0);
}
export function dangerOf(p: TalkStatus['patience']): Danger {
  if (!p || p.endless) return 'ok';
  if (p.left <= 1) return 'last';
  return p.left < p.max ? 'low' : 'ok';
}

export function talkStatus(s: SimState, n: Npc, known: boolean): TalkStatus {
  const tm = tier(s, n), talking = s.talk?.npc === n.id;
  const m = known || tm > 0 ? mood(s, n) : null;
  const patience = talking && s.talk ? (n.loyal || s.talk.patience >= 50 ? { left: 1, max: 1, endless: true } : { left: Math.max(0, s.talk.patience), max: Math.max(s.talk.max ?? 0, s.talk.patience, 1), endless: false }) : null;
  return { tier: tm, tierName: TIERS[tm].name, heart: Math.min(3, n.affinity), patience, mood: m, danger: dangerOf(patience), chat: m ? askOdds(s, 'chat', m) : null };
}

/** The card for one stat: what it is now, and what moves it. */
export function statCard(s: SimState, st: TalkStatus, stat: TalkStat): StatCard {
  const m = st.mood;
  if (stat === 'tier') {
    const rows: [string, string][] = [
      ['💬', t('Stranger: only a chat. One that lands starts the talk')],
      ['💧', t('Talking: water, food, copy their look, a couch at night')],
      ['🚗', t('Friends (♥2): a lift to another district')],
      ['😍', t('Loyal (♥3): never talk to hunters, endless patience')],
    ];
    rows[st.tier] = [rows[st.tier][0], `▸ ${rows[st.tier][1]}`];
    return { title: st.tierName, sub: t('Conversation stage'), icon: '💬', tone: 'calm', text: t('What you can ask depends on how far you have got. Hearts move you up.'), rows };
  }
  if (stat === 'heart') {
    return {
      title: t('♥ {0} of 3', st.heart), sub: t('How much they like you'), icon: '😍', tone: 'love',
      text: st.heart >= 3 ? t('Loyal: they are on your side for good.') : t('{0} more ♥ to make them loyal.', 3 - st.heart),
      rows: [
        ['➕', t('+1 for each chat that lands')],
        ['❗', t('−1 when a neutral person says no, or you wear out their patience')],
        ['🙂', t('♥1 friendly mood · ♥2 Friends (a lift) · ♥3 Loyal')],
      ],
    };
  }
  if (stat === 'patience') {
    const p = st.patience;
    const annoy = m ? CHAT_ANNOY[m] : null;
    const head = !p ? { title: t('Patience'), sub: t('Starts when a chat lands') }
      : p.endless ? { title: t('Endless patience'), sub: t('Loyal') }
        : { title: t('Patience {0} of {1}', p.left, p.max), sub: st.danger === 'last' ? t('One more no and they leave') : st.danger === 'low' ? t('Wearing thin') : t('How many no’s they take') };
    return {
      ...head, icon: '⏳', tone: st.danger === 'last' ? 'danger' : st.danger === 'low' ? 'warn' : 'calm',
      rows: [
        ['❗', t('Every no costs 1')],
        ['💬', annoy != null && m ? t('Chatting on can grate and cost 1: {0} now ({1})', pct(annoy), MOOD_NAME[m].toLowerCase()) : t('Chatting on can grate and cost 1')],
        ['😐', t('Starts by mood: friendly {0}, neutral {1}, tired or suspicious {2}', PATIENCE.friendly, PATIENCE.neutral, PATIENCE.tired)],
        ['😤', t('At 0 they walk off: −1 ♥ and cold for {0}', mins(SNUB_MINUTES))],
        ['👋', t('Walking off, or {0} without a word, also ends it', mins(TALK_IDLE))],
      ],
    };
  }
  if (!m) return { title: t('Mood unknown'), sub: t('Mood'), icon: '❓', tone: 'calm', text: t('Watch them for a moment to read their mood before you try your luck.') };
  const odds: [string, string][] = [
    ['💬', t('Chat lands {0}{1}', pct(askOdds(s, 'chat', m)), st.tier > 0 ? t(' · grates {0}', pct(CHAT_ANNOY[m])) : '')],
    ['💧', t('Water {0} · food {1}', pct(askOdds(s, 'water', m)), pct(askOdds(s, 'food', m)))],
    ['🛋', t('Couch {0} · lift {1}', pct(askOdds(s, 'couch', m)), pct(askOdds(s, 'lift', m)))],
  ];
  return { title: MOOD_NAME[m], sub: t('Mood sets your odds'), icon: MOOD_ICON[m], tone: MOOD_TONE[m], text: MOOD_WHY[m], rows: odds };
}
