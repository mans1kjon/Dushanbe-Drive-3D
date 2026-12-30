# Playable-area road data workflow

The current player movement bounds are X [-1100, 1100] and Z [-2550, 1150] metres in the shared local Dushanbe projection.

Run `npm run fetch:playable-roads` to download OpenStreetMap highway ways covering the corresponding WGS84 bounding box. The output is `src/roads/osm-playable-city.json`.

This file is an audit artifact only. It must not replace `src/city-data.js` until the projected road geometry, topology, intersections, and alignment with the existing landmark and river scene have been checked. The source is © OpenStreetMap contributors, ODbL 1.0.

The tagged fetch workflow also runs `npm run audit:playable-roads` and uploads the raw OSM result as a short-lived Actions artifact for review.

The latest workflow also reports nearest-distance percentiles between OSM road vertices and the existing playable road graph.

The alignment audit exports a second artifact containing OSM road sections that are likely missing from the current game road graph. It is for review only and is not automatically added to gameplay.

All qualifying candidate ways are retained in the review artifact; no top-N truncation is applied.

The OSM refresh is triggered by a tagged commit so the audit artifacts are regenerated from current OpenStreetMap data.
