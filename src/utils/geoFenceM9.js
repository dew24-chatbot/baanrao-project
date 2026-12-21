// จุดอ้างอิงเบื้องต้นโซนคลองห้า (ควรปรับ lat/lng ให้ตรงจุดศูนย์กลางหมู่ 9 จริง)
export const M9_CENTER = { lat: 14.088, lng: 100.728 };
export const M9_RADIUS_METERS = 1500; // ปรับรัศมีตามขนาดพื้นที่หมู่ 9

// กรอบสี่เหลี่ยม [southWest, northEast] สำหรับ maxBounds ของแผนที่
export const M9_BOUNDS = [
  [14.065, 100.705],
  [14.115, 100.755],
];

export function distanceMeters(a, b) {
  const toRad = (v) => (v * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

export function isInsideMoo9(lat, lng) {
  if (typeof lat !== 'number' || typeof lng !== 'number') return false;
  if (Number.isNaN(lat) || Number.isNaN(lng)) return false;
  return distanceMeters({ lat, lng }, M9_CENTER) <= M9_RADIUS_METERS;
}