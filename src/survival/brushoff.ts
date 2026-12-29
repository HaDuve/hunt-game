// Why people who won't chat won't (owner, Dec 2026). Every excuse is true right where they are: where a passer-by is headed and at
// what hour, or what a guest is in the middle of. The same person always gives the same one; two at a table give two halves of it.
import { t } from './i18n';
import type { Guest } from './guests';
import type { Walker } from './transit';

/** A passer-by. `to`: the name of the district they walk to (they may be going down into the metro instead). */
export function passerLine(w: Pick<Walker, 'id' | 'look' | 'metro'>, to: string | null, hour: number): string {
  const out: string[] = [];
  if (hour >= 22 || hour < 5) out.push(t('I don’t talk to strangers at night.'));
  else {
    if (w.metro) out.push(t('My train leaves in two minutes.'));
    else if (to) out.push(t('They’re waiting for me in {0}.', to));
    if (w.look === 'worker') out.push(hour < 10 ? t('I’m late for work.') : hour >= 11 && hour < 14 ? t('I have twenty minutes for lunch.') : t('I’ve talked to people all day.'));
    if (w.look === 'cleaner') out.push(t('Two more buildings, then I’m done.'));
    if (w.look === 'visitor') out.push(t('I’m lost myself.'));
    if (w.look === 'local') out.push(hour >= 17 ? t('My dinner is getting cold.') : t('I walk so I don’t have to talk.'));
  }
  return out[w.id % out.length];
}

/** What a guest is busy with, for the mark: why this chat won't happen. */
export function guestCatch(q: Guest): string {
  if (q.kind === 'arcade') return t('In the middle of a game');
  switch (q.act) {
    case 'dance': return t('Can’t hear you');
    case 'listen': return t('Listening to the lecture');
    case 'cup': return t('Not alone at the table');
    case 'read': return t('Reading');
    case 'sit': return t('Waiting');
    case 'browse': return t('Busy');
  }
}
/** What they say. `again`: you just asked. Empty: they don't even look up. */
export function guestLine(q: Guest, again: boolean): string {
  const of = (...l: string[]) => l[q.seat % l.length];
  if (q.act === 'dance') return again ? t('WHAT?') : of(t('What?'), t('I can’t hear you!'), t('After this song!'), t('Dance or move!'));
  if (q.act === 'listen') return again ? t('Shh!') : of(t('Shh.'), t('This will be in the exam.'), t('After the lecture.'), t('You’re not in this course, are you?'));
  if (again) return t('Still no.');
  if (q.act === 'cup') return of(t('We’re in the middle of something.'), t('Is it about the chair? Take it.'), t('We’re on a date.'), t('Our first one. Bye.'));
  switch (q.kind) {
    case 'arcade': return of(t('Not now. Last life.'), t('Ten more points and I have the record.'));
    case 'boutique': return of(t('Does this make me look like a cop?'), t('I’m just here for the air con.'));
    case 'library': return of(t('This is a library.'), t('Now I’ve lost my page.'));
    case 'courthouse': return of(t('My lawyer says I talk to nobody.'), t('They call my number next.'));
    case 'ticketHall': return of(t('I’m looking for my train.'), t('Four hours till my train. Still no.'));
    case 'laundromat': return of(t('I come here for the quiet.'), t('I’m one sock short. Not now.'));
    default: return of(t('I forgot what I came for. Don’t help.'), t('Just looking. You too, I guess.'));
  }
}
