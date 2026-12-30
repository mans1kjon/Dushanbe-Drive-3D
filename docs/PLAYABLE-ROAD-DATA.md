# Playable-area road data workflow

The current player movement bounds are X [-1100, 1100] and Z [-2550, 1150] metres in the shared local Dushanbe projection.

Run `npm run fetch:playable-roads` to download OpenStreetMap highway ways covering the corresponding WGS84 bounding box. The output is `src/roads/osm-playable-city.json`.

This file is an audit artifact only. It must not replace `src/city-data.js` until the projected road geometry, topology, intersections, and alignment with the existing landmark and river scene have been checked. The source is © OpenStreetMap contributors, ODbL 1.0.

The tagged fetch workflow also runs `npm run audit:playable-roads` and uploads the raw OSM result as a short-lived Actions artifact for review.

The latest workflow also reports nearest-distance percentiles between OSM road vertices and the existing playable road graph.

The alignment audit exports a second artifact containing OSM road sections that are likely missing from the current game road graph. It is for review only and is not automatically added to gameplay.

All qualifying candidate ways are retained in the review artifact; no top-N truncation is applied.

The OSM refresh is triggered by a tagged commit so the audit artifacts are regenerated from current OpenStreetMap data.

## Audit outputs

When the playable-area fetch is run, the validation workflow now publishes three separate artifacts:

- `osm-playable-city-road-data`: the fetched OpenStreetMap source geometry.
- `osm-playable-road-candidates`: candidate road paths clipped to the current player bounds and not closely aligned with the existing game road graph. These are review candidates, not automatically approved scene geometry.
- `osm-playable-road-audit`: distance statistics and nearest-road examples comparing the OSM vertices with the current game road graph.

Review the candidate paths and audit report together before integrating any road geometry into the 3D scene. The audit does not modify the playable road graph.

## Geometry review checkpoint

The first full playable-area fetch returned 1,168 OSM ways covering approximately 169.2 km of mapped road geometry. Candidate generation is intentionally conservative and produces review-only paths; it does not mean every candidate is safe to add. In particular, short clipped fragments, unnamed service roads, and paths with sparse in-bounds samples must be checked for continuity and junction connectivity before scene integration.
