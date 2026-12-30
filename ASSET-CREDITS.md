# Asset attributions

## Road surface — Asphalt 02

- Original texture: **Asphalt 02**, Rob Tuytel, [Poly Haven](https://polyhaven.com/a/asphalt_02).
- License: [CC0](https://polyhaven.com/license).
- The packed texture supplied in the kiwidevai source archive was decoded into separate albedo, roughness, and subtle bump maps, optimized to 256×256 WebP, and embedded in `src/asphalt.js` for offline use.
- The material is applied through the existing Three.js asphalt pipeline to the boulevard, mapped city roads, and bridge decks.

## Vehicle and metal reflections

- [Kloppenheim 06 Pure Sky](https://polyhaven.com/a/kloppenheim_06_puresky), Poly Haven, CC0.
- The original archive panorama is downsampled to a 512×256 WebP equirectangular reflection map and embedded in `src/city.js`. It affects material reflections only; the game's sky background remains unchanged.

## Traffic vehicle models

- Five original traffic vehicle models by [Tevy](https://tevy.dev/models), licensed CC0 1.0: [delivery van](https://tevy.dev/models/delivery-van), [SUV](https://tevy.dev/models/suv), [hatchback](https://tevy.dev/models/hatchback), [estate car](https://tevy.dev/models/estate-car), and [family sedan](https://tevy.dev/models/family-sedan).
- The source `traffic.bin` contains two LOD levels per vehicle type. The Three.js port retains the packed geometry and wheel-animation metadata.

## Dushanbe streets, buildings, and landmark footprints

- Geographic road and building data, including the expanded OSM road supplement and landmark outlines, © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
- License: [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
- The game stores a local metric projection of the source geometry and renders it with Three.js. The original OSM data remains credited in the source data files.
- The Tajikistan atlas additionally contains country, oblast, and district boundaries, 8,352 major-road geometries, and 2,039 settlement records from OpenStreetMap.

## Daylight cloud panorama

- [Table Mountain 2](https://polyhaven.com/a/table_mountain_2), [Farm Field](https://polyhaven.com/a/farm_field), [Aristea Wreck](https://polyhaven.com/a/aristea_wreck), and [Kloppenheim 07](https://polyhaven.com/a/kloppenheim_07), Poly Haven, CC0.
- A compact 1024×512 WebP sky strip from the original archive's cloud atlas is embedded in `src/sky-texture.js` and used by the camera-following sky dome.

## Street-tree foliage

- [Tree Small 02](https://polyhaven.com/a/tree_small_02), [Island Tree 01](https://polyhaven.com/a/island_tree_01), and [Jacaranda Tree](https://polyhaven.com/a/jacaranda_tree), Poly Haven, CC0.
- The original archive's `boulevard.webp` vegetation atlas supplies a compact alpha-cutout tree billboard in `src/vegetation-texture.js`; the city uses crossed instanced billboards on wider streets.
