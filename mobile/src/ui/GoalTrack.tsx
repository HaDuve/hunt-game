// The long-term goal on screen (decision 182): three copies of the evidence, joined by a wire, ending at THE END.
// It reads as a finite track on purpose: until the twist, breaking the story is the end of the game.
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { HOODS, LEAKS } from '../../../src/survival/meta';
import { A, DOLL, grad, r, T, type, u } from './theme';
import { plate, well } from './hudLook';
import { Icon } from './Icon';
import { Info, type HintBody } from './hint';
import { blink, popChip } from './anim';
import { goalCopy, goalNodes } from './ending';
import { t } from '../../../src/survival/i18n';

const hoodC = (i?: number) => (HOODS[i ?? 0] ?? HOODS[0]).c;

/** The goal's mini card: what it is, and how far along you are. */
export const goalHint = (ng: number, copies: number, wins: number): HintBody => {
  const c = goalCopy(ng, copies);
  return { title: c.kicker, sub: t('{0} of {1} copies out', Math.min(copies, LEAKS), LEAKS), icon: 'news', tone: T.mint, text: c.text, rows: [['check', t('{0} escape{1} so far', wins, wins === 1 ? '' : 's')], ['star', c.status]] };
};

/** `size`: sm for the slot cards, md for the title and the unlocks, lg for the case file. `fresh`: the newest copy pops. */
export function GoalTrack({ crew, ng, wins = 0, size = 'md', fresh, label = true }: { crew: { hood: number }[]; ng: number; wins?: number; size?: 'sm' | 'md' | 'lg'; fresh?: boolean; label?: boolean }) {
  const nodes = goalNodes(crew);
  const copies = Math.min(crew.length, LEAKS);
  const c = goalCopy(ng, copies);
  const d = size === 'lg' ? 28 : size === 'md' ? 20 : 12;
  const wire = size === 'lg' ? 14 : size === 'md' ? 12 : 6;
  const done = copies >= LEAKS;
  const track = (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {nodes.map((n, i) => {
        const lit = n.state === 'done';
        const col = DOLL ? T.mint : n.kind === 'copy' && lit ? hoodC(n.hood) : T.mint;
        const wireLit = i > 0 && nodes[i - 1].state === 'done';
        return (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center' }}>
            {i > 0 ? <View style={{ width: u(wire), height: u(size === 'sm' ? 1.5 : 2), backgroundColor: wireLit ? T.mint : T.lineHi, opacity: wireLit ? 0.9 : 0.6 }} /> : null}
            {n.kind === 'copy' ? (
              <Animated.View style={[{ width: u(d), height: u(d), borderRadius: u(DOLL ? r.xs : size === 'sm' ? 3 : 5), alignItems: 'center', justifyContent: 'center', borderWidth: size === 'sm' ? 1 : 1.5 },
                lit ? { backgroundColor: col, borderColor: col, boxShadow: DOLL ? undefined : `0 0 ${size === 'sm' ? 6 : 12}px ${col}77` } : { borderColor: n.state === 'next' ? `${T.mint}cc` : T.lineHi, borderStyle: 'dashed', ...(DOLL ? { ...well(r.xs), borderStyle: 'solid' } : null) },
                fresh && lit && i === copies - 1 ? popChip : null, !DOLL && n.state === 'next' && size !== 'sm' ? blink(1600, 0.45) : null]}>
                {lit && size !== 'sm' ? <Icon e="check" size={size === 'lg' ? 'sm' : 'xs'} color={T.void} weight={3} /> : null}
              </Animated.View>
            ) : (
              // The end: the front page, once the third copy is out.
              <View style={[{ flexDirection: 'row', alignItems: 'center', gap: u(4), height: u(d), paddingHorizontal: u(size === 'sm' ? 3 : 7), borderRadius: u(size === 'sm' ? 3 : 4), borderWidth: size === 'sm' ? 1 : 1.5 },
                n.state === 'done' ? { borderColor: T.amber, backgroundColor: A.amber(0.18), boxShadow: DOLL ? undefined : `0 0 14px ${A.amber(0.35)}` } : { borderColor: `${T.amber}88` }, DOLL ? { borderWidth: 0, backgroundColor: 'transparent' } : null]}>
                <Icon e="news" size={size === 'lg' ? 'sm' : 'xs'} color={T.amber} />
                {size !== 'sm' ? <Text style={type.label(size === 'lg' ? 'md' : 'sm')}>{c.end}</Text> : null}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
  const a11y = t('{0}: {1} of {2} copies of the evidence out{3}', c.kicker, copies, LEAKS, done ? '' : `, ${c.status}`);
  if (size === 'sm') return <Info hint={goalHint(ng, copies, wins)} label={a11y} style={{ alignSelf: 'flex-start' }}>{track}</Info>;
  return (
    <Info pad hint={goalHint(ng, copies, wins)} label={a11y} style={{ borderRadius: u(r.md), alignSelf: size === 'md' ? 'flex-start' : 'stretch' }}>
      <View style={[{ gap: u(size === 'lg' ? 8 : 6), padding: u(size === 'lg' ? 12 : 9), paddingRight: u(12), borderRadius: u(r.md), borderWidth: 1, borderColor: `${T.mint}44`, borderLeftWidth: 2, borderLeftColor: T.mint },
        DOLL ? { ...plate(), borderLeftWidth: 0 } : grad(`linear-gradient(135deg, ${A.mint(0.10)}, ${A.sheet(0.9)} 65%)`)]}>
        {label ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(8) }}>
            <Text style={type.label(size === 'lg' ? 'base' : 'md')}>{c.kicker}</Text>
            <View style={{ flex: 1 }} />
            <Text style={[type.num(size === 'lg' ? 'base' : 'md', '800'), { color: done ? T.mint : T.ink2 }]}>{`${copies}/${LEAKS}`}</Text>
          </View>
        ) : null}
        {track}
      </View>
    </Info>
  );
}
