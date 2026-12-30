# Asset attributions

## Road surface — Asphalt 02

- Original texture: **Asphalt 02**, Rob Tuytel, [Poly Haven](https://polyhaven.com/a/asphalt_02).
- License: [CC0](https://polyhaven.com/license).
- The packed texture supplied in the kiwidevai source archive was decoded into separate albedo and roughness maps, optimized to 256×256 WebP, and embedded in `src/asphalt.js` for offline use.
- The material is applied through the existing Three.js asphalt pipeline to the boulevard, mapped city roads, and bridge decks.

## Vehicle and metal reflections

- [Kloppenheim 06 Pure Sky](https://polyhaven.com/a/kloppenheim_06_puresky), Poly Haven, CC0.
- The original archive panorama is downsampled to a 512×256 WebP equirectangular reflection map and embedded in `src/city.js`. It affects material reflections only; the game's sky background remains unchanged.
