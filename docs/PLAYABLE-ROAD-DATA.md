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

## First full-area audit baseline (2026-12-30)

The fetched dataset contained 1,168 OSM ways (169,210 m mapped), including 8,712 geometry vertices; 7,558 vertices fell inside the current player movement bounds. The current game graph contained 700 road segments. Nearest-road distance for in-bounds OSM vertices was 35.6 m at the 25th percentile, 94.5 m at the median, and 648.8 m at the 95th percentile; 1,355 vertices were within 25 m and 3,896 within 100 m. The review-only candidate export contained 182 ways. These values show that the existing graph covers part of the mapped area but is not yet a complete match to the OSM road network. They are not a license to replace the existing graph wholesale.

The audit now also computes connected components for clipped OSM road paths, snapping path endpoints within 2 m. This is a first-pass topology diagnostic: it does not detect every crossing between ways and does not itself certify that a route is drivable. Use the component distribution alongside geometric alignment before adding paths to the game.

## Topology audit method update

The playable-area Overpass query now requests full way bodies together with geometry and preserves each way's ordered OSM node IDs in the source artifact. The connectivity audit unions road ways that share an OSM node inside the player bounds, including shared nodes located in the middle of a way rather than only at its endpoints. The report includes the number of shared node references and the number of ways whose node IDs were unavailable. This is more reliable than the previous 2 m endpoint-only heuristic. It still does not automatically resolve grade-separated crossings, turn restrictions, or legal routing; those remain separate validation requirements.

Refresh the source and topology report with the repository's `[fetch-playable-roads]` tagged validation workflow after changes to the Overpass query or audit algorithm.
