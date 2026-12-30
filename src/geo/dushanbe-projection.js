/**
 * Shared local metric projection for Dushanbe game-map coordinates.
 * Anchor: Dusti Square, tied to the existing mapped road point (-76.6, 179.9).
 * Input: WGS84 latitude/longitude in decimal degrees.
 * Output: local metres; +X east, +Z north.
 *
 * This is a local equirectangular approximation suitable for this city-scale
 * scene, not a general-purpose geodetic projection.
 */
export const DUSHANBE_MAP_ANCHOR = Object.freeze({
  lat: 38.57389,
  lon: 68.78528,
  x: -76.6,
  z: 179.9
});

const METRES_PER_DEGREE = 111320;
const longitudeScale = Math.cos(DUSHANBE_MAP_ANCHOR.lat * Math.PI / 180);

export function projectWgs84(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new TypeError('projectWgs84 expects finite latitude and longitude values');
  }
  return {
    x: DUSHANBE_MAP_ANCHOR.x + (lon - DUSHANBE_MAP_ANCHOR.lon) * METRES_PER_DEGREE * longitudeScale,
    z: DUSHANBE_MAP_ANCHOR.z + (lat - DUSHANBE_MAP_ANCHOR.lat) * METRES_PER_DEGREE
  };
}
