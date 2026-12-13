# Hunt Game (working title)

> Draft one-page vision. Open questions are marked **[?]** and get resolved in the grilling session.

## Core fantasy
One player is the **Runner**, hiding somewhere in a city. Everyone else is a **Hunter**, closing in on a ghost they only glimpse through pings, tickets and tells.

## Two layers
| Layer | Mode | What happens |
|---|---|---|
| **Grid Map** | Turn-based | Tactical moves on a node/grid board. Jokers are played here. |
| **City Map** ("map map") | Real-time, between turns | Short timed window: choose transport (ticket), react to pings, reposition. |

## Building blocks (inspired by the genre, not a copy)
| Block | Inspiration | Purpose |
|---|---|---|
| Transport tickets | hidden-movement board games | Every move leaks *how* you moved, not *where* |
| Pings | real-life manhunt videos | Periodic location reveals on both maps, tension spikes |
| Jokers | — | One-shot rule breaks on the grid (double move, fake ping, blackout…) |

## Design pillars [?]
1. **Paranoia over perfect info**: every reveal is partial.
2. **Every turn is a bluff**: the Runner's ticket choice is the main interesting decision.
3. **Short and tense**: a full hunt fits in ~10 minutes.

## Hook (one sentence) [?]
*Hide-and-seek on a city map where every bus you take is a clue.*

## Tech
- PoC: web, portrait, phone max-width (~430px), pass-and-play or vs. bot.
- Target: native mobile later; keep logic in a pure TS core so it ports.

## Process
Vision → ugly prototype ("find the fun") → vertical slice → production with living GDD (MoSCoW).

## Won't do
- Recreate any existing board game's map, names, art or rules verbatim.
