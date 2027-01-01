// The console at the top (decisions 71 and 252): two rows and a thin foot line (Rewards.tsx). Row 1: the clock, the place and
// the day, and on a sunk board the shards (with the whole key: the hours to the backdoor) and the time to the next ping, with the wanted stars once there is one. Row 2:
// your outfit, whose ring says whether you are hidden (the largest mark up here), and the three needs: the ring round the
// icon is how much is left, and a tube grows out of it once they are low. At its end, the implants of this run. A tap anywhere opens the card that names them all (Signs in Overlays.tsx).
import { useState } from 'react';
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { shardsNeeded } from '../../../src/survival/sim';
import { t } from '../../../src/survival/i18n';
import { useGame, useGameObj } from './useGame';
import { font, RAW, uiScale, T, tabular, type, u, useViewport, word } from './theme';
import { Icon } from './Icon';
import { CHIP, ImplantChip, StarLamps, Cell, token, NeedGauge, OutfitBadge, well } from './hudLook';
import { blink, motion, popChip } from './anim';
import { Info } from './hint';
import { NEED_LOW, chipRow, door, hasKey, implants, needs, outfit, ping, pingShown, place, shards, speedhunt, wanted } from './readouts';

/** The clock, and where you are. `tight`: little room beside it (stars on a narrow phone), so a long name gives up the sun. */
export function Clock({ tight }: { tight?: boolean }) {
  const g = useGameObj(), p = useGame((x) => place(x.s)), slim = useViewport().width < 350, long = p.name.length;
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(4) }}>
        {slim || (tight && long > 9) ? null : <Icon e={p.sun} size="lg" color={T.amber} />}
        <Text style={type.num(slim ? 'lg' : 'xl', '900')}>{p.time}</Text>
        {p.exit ? <Icon e="door" size="md" color={T.mint} /> : null}
      </View>
      <Info hint={p.card} label={p.name} onTap={() => g.openSigns()} style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={word(tight || slim ? (long > 9 ? 'xs' : 'sm') : long > 16 ? 'xs' : long > 11 ? 'sm' : 'md', '800', { letterSpacing: 0 })}>{p.name}</Text>
        <Text numberOfLines={1} style={[font('xs', '700', { color: T.ink2 }), tabular]}>{p.day}</Text>
      </Info>
    </>
  );
}
/** What the corp is up to: wanted stars (only once one is lit, or the step on the mark would light one), shards, the next ping. */
export function CorpBoard({ slim }: { slim?: boolean }) {
  const g = useGameObj();
  const h = useGame((x) => ({ stars: x.s.wanted, next: starNext(x), found: x.s.runner.clues, all: shardsNeeded(x.s), wanted: wanted(x.s), shards: shards(x.s), door: hasKey(x.s) ? door(x.s) : null, ping: ping(x.s), pinged: pingShown(x.s, ping(x.s)) }));
  const last = !h.pinged, st = h.ping.state, ink = st === 'soon' ? T.amberInk : st === 'fired' || st === 'decoy' ? T.bg : st === 'calm' ? T.mint : T.ink, tap = () => g.openSigns();
  return (
    <View style={[well(), { flexDirection: 'row', alignItems: 'center' }]}>
      {h.stars || h.next ? <Info hint={h.wanted} label={h.wanted.label} onTap={tap}><Cell slim={slim}><Animated.View key={h.stars} style={motion.still ? null : popChip}><StarLamps wanted={h.stars} size={slim ? 12 : 14} next={h.next} /></Animated.View></Cell></Info> : null}
      {/* Once the key is whole its count says nothing any more: the hours to the backdoor take its place. */}
      {h.door ? <Info hint={h.door} label={h.door.label} onTap={tap}><Cell last={last} slim={slim}><Icon e="door" size="sm" color={h.door.tone} /><Text style={[type.num('md'), { color: h.door.tone }]}>{h.door.value}</Text></Cell></Info>
        : <Info hint={h.shards} label={h.shards.label} onTap={tap}><Cell last={last} slim={slim}><Icon e="shard" size="sm" color={T.cyan} /><Text style={type.num('md')}>{h.found}<Text style={{ color: T.muted }}>/{h.all}</Text></Text></Cell></Info>}
      {h.pinged ? <Info hint={h.ping} label={h.ping.label} onTap={tap}><Animated.View style={st === 'soon' ? blink(1000) : null}><Cell last slim={slim} glow={st === 'fired' ? T.ink : st === 'decoy' ? T.mint : st === 'soon' ? T.amber : undefined}>
        <Icon e={h.ping.icon} size="sm" color={ink} /><Text style={[type.num('md'), { color: ink, minWidth: u(24), textAlign: 'center' }]}>{h.ping.value}</Text>
      </Cell></Animated.View></Info> : null}
    </View>
  );
}
/** A speedhunt is on: which ping, and till when, or who it is after once you know. Red until you know that
 *  it is after somebody else. Nothing while none is on. */
export function SpeedRow() {
  const g = useGameObj(), h = useGame((x) => speedhunt(x.s));
  if (!h) return null;
  const hot = h.tone === T.danger, ink = hot ? RAW.white : T.ink;
  return (
    <Info hint={h} label={h.label} onTap={() => g.openSigns()}>
      <View accessibilityLiveRegion="polite" style={[well(), { flexDirection: 'row', alignItems: 'center', gap: u(7), height: u(32), paddingHorizontal: u(8), borderWidth: 1.5, borderColor: h.tone }, hot ? { backgroundColor: T.dangerDeep } : null]}>
        <Icon e={h.icon} size="lg" color={h.tone} />
        <Animated.View key={h.ping} style={[{ flex: 1, minWidth: 0 }, motion.still ? null : popChip]}><Text numberOfLines={1} style={[font('base', '800', { color: ink }), tabular]}>{h.title}</Text></Animated.View>
        <Text numberOfLines={1} style={[font('sm', '800', { color: h.who && !hot ? h.tone : ink }), tabular]}>{h.who ?? h.value}</Text>
      </View>
    </Info>
  );
}
const starNext = (g: ReturnType<typeof useGameObj>) => !!g.shown()?.step.preview?.star;
export function Hud() {
  const stars = useGame((g) => g.s.wanted > 0 || starNext(g)), { width } = useViewport(), tight = stars && width < 400;
  return (
    <>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(7), minHeight: u(32) }}>
      <Clock tight={tight} />
      <CorpBoard slim={tight || width < 350} />
    </View>
    <SpeedRow />
    </>
  );
}

/** Your outfit and needs. A bare Custom run has no card that names every sign, so there a tap shows the one you tapped, like a hover. */
export function Needs() {
  const g = useGameObj(), n = useGame((x) => ({ outfit: outfit(x.s), needs: needs(x), silent: x.silent })), tap = n.silent ? undefined : () => g.openSigns();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(10), height: u(38) }}>
      <Info stat hint={n.outfit} label={n.outfit.label} onTap={tap}><OutfitBadge icon={n.outfit.icon} state={n.outfit.state} /></Info>
      {n.needs.map((x) => <Info key={x.icon} stat hint={x} label={x.label} onTap={tap} style={x.v > NEED_LOW ? null : { flex: 3, minWidth: 0, maxWidth: u(104) }}><NeedGauge n={x} /></Info>)}
      <Implants />
    </View>
  );
}

/** Every implant of this run, at the right end of the needs' row. A low need's tube takes the room first; then they close up, and
 *  the plain ones become a count. With room for one only, it is the implants' own sign. A tap opens the sheet with all of them in words. */
export function Implants() {
  const g = useGameObj(), held = useGame((x) => implants(x.s)), [w, setW] = useState(0);
  if (!held.length) return null;
  const { shown, step } = chipRow(held.length, w, CHIP), tap = () => g.openSigns('implants'), more = held.length - shown;
  const at = (i: number) => ({ marginLeft: i ? u(step - CHIP) : 0 });
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width / uiScale())} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: u(CHIP), height: u(CHIP), flexDirection: 'row', justifyContent: 'flex-end' }}>
      {w ? held.slice(0, shown).map((h, i) => (
        <Info key={h.k} hint={h} label={h.label} onTap={tap} style={at(i)}><Animated.View key={h.rank} style={motion.still ? null : popChip}><ImplantChip h={h} /></Animated.View></Info>
      )) : null}
      {w && more ? <Info hint={t('All implants of this run')} label={t('{0} more implants', more)} onTap={tap} style={at(shown)}><View style={token(CHIP)}>{shown ? <Text style={[type.num('xs', '800'), { color: T.ink }]}>{`+${more}`}</Text> : <Icon e="implant" size="sm" />}</View></Info> : null}
    </View>
  );
}
