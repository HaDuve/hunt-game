// For tests that need hunters on the street from the first minute: since decision 338 a run starts with all of them at their HQ.
import { CITY } from './city';
import { release } from './corp';
import type { SimState } from './sim';
import { dist } from './world';

/** Every hunter on patrol somewhere in the district they are planned for, rested, and none of them due back. */
export function atPosts(s: SimState): SimState {
  if (!s.corp) return s;
  s.corp.brief = undefined; s.corp.breakAt = 1e9;
  for (const h of s.hunters) {
    if (h.op) continue;
    release(s, h);
    h.district = h.post ?? h.district; h.needs = { hunger: 100, energy: 100 }; h.path = [];
    // Not right beside you.
    const st = CITY[h.district].streets.filter((p) => h.district !== s.d || dist(p, s.runner.pos) > 30);
    h.pos = { ...st[(h.id * 997 + 131) % st.length] };
  }
  return s;
}
