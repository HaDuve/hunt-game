# City map art

`assets/city-map.jpg` shows central Hamburg (Alster, old town, Speicherstadt, Elbe harbour). It is rendered from
OpenStreetMap data (© OpenStreetMap contributors, ODbL; the credit sits under the in-game map) in the game's dark neon palette.

To rebuild it:
1. Fetch the data for the bbox `53.532,9.965,53.5688,10.015` from an Overpass server into `hh.json`, with `out geom`. Query roads, buildings, water, parks, rail and piers.
2. Run `node render.cjs`. It writes `city.svg` at 1360×1680.
3. Screenshot `city.svg` at 1360×1680 to a JPEG (quality 82) with any headless Chromium.
