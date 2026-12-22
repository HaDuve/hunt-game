// The twelve districts in one hand: each has its own plaster, roofs, joinery and trees, close enough to share a street
// sign, far enough apart to know where you are with the names switched off. Order: city.ts KINDS.
import { hash } from '../props';
import type { Leaves } from './nature';
import type { Top } from './rooftops';

export type Fit = 'fan' | 'tank' | 'mast' | 'garden' | 'stack' | 'solar' | 'laundry' | 'deck' | 'duct' | 'drone';
export type Quarter = {
  /** Four plasters and two or three roofs; blocks pick one, a few houses pick again. */
  walls: string[]; roofs: string[]; trim: string;
  /** Joinery: doors, shutters, window boxes. */
  wood: string[]; leaves: Leaves[];
  /** Window family: sash, wide office glass, factory grid, arched. */
  win: 'sash' | 'wide' | 'grid' | 'arch';
  /** Roof shapes where nobody can climb, and what stands on the flat ones (town.ts `roof`), most common first. */
  tops: Top[]; kit: Fit[];
  /** The colour its paving leans to: squares and pavements are the ground of every picture, so each district lays its own. */
  stone: string;
  /** What its neon shows (signs.ts ICONS). */ signs: string[];
  landmark: 'clock' | 'spire' | 'crane' | 'windmill' | 'bowl' | 'dome' | 'departures' | 'stack' | 'cistern' | 'star' | 'cupola' | 'relay';
};
export const QUARTERS: Quarter[] = [
  /* old town   */ { walls: ['#d8a878', '#c98d68', '#dcbf95', '#b9785c'], roofs: ['#8a4a44', '#79413f', '#94584a'], trim: '#f0dfc2', wood: ['#5f7f6c', '#7a4a34', '#8a3f3a'], leaves: ['park', 'olive'], win: 'arch', tops: ['gable', 'mansard'], kit: ['stack', 'garden', 'laundry', 'stack', 'deck'], stone: '#c9a58c', signs: ['bowl', 'cat', 'book'], landmark: 'clock' },
  /* downtown   */ { walls: ['#5d719c', '#d2d0dc', '#7f78a8', '#a9bccb'], roofs: ['#3f4470', '#6a5f86', '#4a6480'], trim: '#dcdcea', wood: ['#33507a', '#4c3f68', '#1f6f80'], leaves: ['teal'], win: 'wide', tops: ['step', 'hut', 'step'], kit: ['fan', 'solar', 'mast', 'duct', 'drone'], stone: '#8f9dbb', signs: ['bolt', 'eye', 'crown', 'train'], landmark: 'spire' },
  /* harbor     */ { walls: ['#b8674f', '#6d979c', '#c99a62', '#88a08c'], roofs: ['#2f6a78', '#3f5f7a', '#2f6a78'], trim: '#e8dcc6', wood: ['#1f5f73', '#a8432f', '#d9a03f'], leaves: ['teal', 'park'], win: 'grid', tops: ['saw', 'gable'], kit: ['duct', 'mast', 'tank', 'fan', 'stack'], stone: '#94a6a8', signs: ['fish', 'anchor', 'spanner', 'cat'], landmark: 'crane' },
  /* riverside  */ { walls: ['#ead9bd', '#d4dcc0', '#e6c8ac', '#c4d6cf'], roofs: ['#6d5a86', '#4f7a66', '#96604f'], trim: '#fbf0dc', wood: ['#4f8f80', '#7a6aa0', '#b9683f'], leaves: ['park', 'park', 'blossom'], win: 'sash', tops: ['gable', 'glass'], kit: ['garden', 'deck', 'solar', 'garden', 'laundry'], stone: '#c8bfa0', signs: ['flower', 'fish', 'heart', 'moon'], landmark: 'windmill' },
  /* market     */ { walls: ['#e2b27c', '#d9976a', '#ecca94', '#cc8060'], roofs: ['#a04038', '#b8652f', '#8a3348'], trim: '#f8e6c4', wood: ['#1f7f80', '#a8323a', '#c98a24'], leaves: ['olive', 'park'], win: 'arch', tops: ['vault', 'gable'], kit: ['laundry', 'tank', 'stack', 'deck', 'garden'], stone: '#d6a47c', signs: ['bowl', 'fish', 'heart', 'flower'], landmark: 'bowl' },
  /* campus     */ { walls: ['#b0604a', '#a0523f', '#c27a5c', '#985043'], roofs: ['#4d5670', '#5b4c56', '#3f5163'], trim: '#f0dcc0', wood: ['#2f5f4f', '#3f4f7a', '#6e4229'], leaves: ['autumn', 'park', 'autumn'], win: 'arch', tops: ['mansard', 'gable'], kit: ['solar', 'stack', 'mast', 'garden', 'solar'], stone: '#b98f80', signs: ['book', 'bolt', 'note', 'cup'], landmark: 'dome' },
  /* station    */ { walls: ['#8aa3bd', '#c9a988', '#7597a8', '#b3a0b8'], roofs: ['#454c62', '#565e74', '#3b4058'], trim: '#e6e4e8', wood: ['#1f5f9a', '#4c5a74', '#c98a24'], leaves: ['teal', 'park'], win: 'wide', tops: ['vault', 'saw'], kit: ['fan', 'duct', 'mast', 'solar', 'drone'], stone: '#a0a6b4', signs: ['train', 'cup', 'eye', 'star'], landmark: 'departures' },
  /* yards      */ { walls: ['#b06a48', '#5f858c', '#c48e4e', '#7f7396'], roofs: ['#9a4e34', '#7d4436', '#8a5a3a'], trim: '#cdb9a2', wood: ['#c9582f', '#4c5a6a', '#d9a03f'], leaves: ['olive'], win: 'grid', tops: ['saw', 'hut'], kit: ['tank', 'duct', 'fan', 'tank', 'stack'], stone: '#a88f80', signs: ['spanner', 'bolt', 'anchor', 'cat'], landmark: 'stack' },
  /* suburbs    */ { walls: ['#f0cd98', '#98c4d2', '#e8a294', '#b6d08c'], roofs: ['#7a5a54', '#586a80', '#96604f'], trim: '#fff6e6', wood: ['#d0705a', '#4f8a9a', '#7a9a5a'], leaves: ['park', 'blossom', 'autumn'], win: 'sash', tops: ['hip', 'gable'], kit: ['solar', 'laundry', 'garden', 'stack', 'deck'], stone: '#cdb79a', signs: ['house', 'flower', 'heart', 'cat'], landmark: 'cistern' },
  /* strip      */ { walls: ['#8f4a86', '#4a5fa8', '#7446a0', '#b8566e'], roofs: ['#3a2c50', '#2f3558', '#4a2f4c'], trim: '#d9b8e0', wood: ['#1f8f9a', '#d0407f', '#e0a02f'], leaves: ['teal', 'blossom'], win: 'wide', tops: ['step', 'vault'], kit: ['deck', 'drone', 'fan', 'mast', 'garden'], stone: '#9c94a0', signs: ['note', 'star', 'moon', 'heart'], landmark: 'star' },
  /* civic      */ { walls: ['#e6cb98', '#d3b9a0', '#b9cbae', '#dcae84'], roofs: ['#5f9484', '#4d8076', '#6f8f94'], trim: '#fffaec', wood: ['#2f5f5a', '#6e4229', '#3f4f6a'], leaves: ['park', 'olive'], win: 'arch', tops: ['mansard', 'step'], kit: ['garden', 'fan', 'solar', 'stack', 'mast'], stone: '#cfc2a4', signs: ['crown', 'book', 'eye', 'flower'], landmark: 'cupola' },
  /* underpass  */ { walls: ['#9a82a6', '#b09874', '#6d9698', '#b0786a'], roofs: ['#5a4a7c', '#8a5648', '#3f6a68'], trim: '#c6beb8', wood: ['#c9583c', '#3f7f80', '#8a6a9a'], leaves: ['olive', 'teal'], win: 'grid', tops: ['hut', 'saw'], kit: ['mast', 'laundry', 'tank', 'fan', 'duct'], stone: '#a3a294', signs: ['moon', 'cat', 'spanner', 'note'], landmark: 'relay' },
];
export const quarter = (kind: number) => QUARTERS[kind % QUARTERS.length];
/** Which of a district's plasters (or roofs) a cell wears: by block, one house in six its own. */
export const pickOf = <T>(list: readonly T[], kind: number, x: number, y: number, salt: number): T => {
  const own = hash(x, y, kind + salt + 7) < 0.17, bx = own ? x : Math.floor(x / 4), by = own ? y : Math.floor(y / 4);
  return list[Math.floor(hash(bx, by, kind * 13 + salt) * list.length)];
};
