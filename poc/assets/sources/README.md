`scans.json` lists the CC0 photo scans (Poly Haven, ambientCG) that `npm run scans` downloads, verifies and converts into the tiling slots. Raw downloads go to `build/scans/` and are never committed.

Manual override: drop a CC0 PNG here named after the slot it replaces (e.g. `asphalt_color.png`); it wins over the scan. Log each in ../LICENSES.md.
