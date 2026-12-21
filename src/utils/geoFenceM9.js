export const M9_CENTER = {
  lat: 14.107679658443603,
  lng: 100.70408969676787,
};

// ปรับรัศมีตามขนาดจริงของหมู่ 9 ต.คลองห้า (เช่น 1000 - 1500 เมตร)
export const M9_RADIUS_METERS = 1500;

export const M9_BOUNDS = [
  [M9_CENTER.lat - 0.035, M9_CENTER.lng - 0.045],
  [M9_CENTER.lat + 0.035, M9_CENTER.lng + 0.045],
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
  return distanceMeters(latNum, lngNum, M9_CENTER.lat, M9_CENTER.lng) <= M9_RADIUS_METERS;
}