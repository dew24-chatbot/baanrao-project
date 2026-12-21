export const M9_CENTER = {
  lat: 14.105333640885096,
  lng: 100.71018502440722,
};

// ปรับระยะครึ่งกรอบ (เมตร) — เพิ่มฝั่งซ้าย-ขวา (ตะวันออก-ตะวันตก)
export const M9_HALF_LAT_METERS = 850;  // เหนือ-ใต้
export const M9_HALF_LNG_METERS = 1450; // ซ้าย-ขวา (ตะวันออก-ตะวันตก)

const LAT_DELTA = M9_HALF_LAT_METERS / 111320;
const LNG_DELTA =
  M9_HALF_LNG_METERS / (111320 * Math.cos((M9_CENTER.lat * Math.PI) / 180));

export const M9_BOUNDS = [
  [M9_CENTER.lat - LAT_DELTA, M9_CENTER.lng - LNG_DELTA],
  [M9_CENTER.lat + LAT_DELTA, M9_CENTER.lng + LNG_DELTA],
];

export const M9_BOX_POLYGON = [
  [M9_CENTER.lat + LAT_DELTA, M9_CENTER.lng - LNG_DELTA],
  [M9_CENTER.lat + LAT_DELTA, M9_CENTER.lng + LNG_DELTA],
  [M9_CENTER.lat - LAT_DELTA, M9_CENTER.lng + LNG_DELTA],
  [M9_CENTER.lat - LAT_DELTA, M9_CENTER.lng - LNG_DELTA],
];

export function distanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (v) => (v * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function isInsideMoo9(lat, lng) {
  const latNum = Number(lat);
  const lngNum = Number(lng);
  if (Number.isNaN(latNum) || Number.isNaN(lngNum)) return false;

  const [[minLat, minLng], [maxLat, maxLng]] = M9_BOUNDS;
  return (
    latNum >= minLat &&
    latNum <= maxLat &&
    lngNum >= minLng &&
    lngNum <= maxLng
  );
}