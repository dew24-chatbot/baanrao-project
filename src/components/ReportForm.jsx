import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Copy, Check, MapPin, Trash2, AlertTriangle } from 'lucide-react';
import { supabase, uploadComplaintImage } from '../supabaseClient';
import { STATUS_META, notifyNewComplaint } from '../constants/complaintMeta';
import {
  M9_CENTER,
  M9_BOUNDS,
  M9_BOX_POLYGON,
  distanceMeters,
  isInsideMoo9,
} from '../utils/geoFenceM9';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const [[MIN_LAT, MIN_LNG], [MAX_LAT, MAX_LNG]] = M9_BOUNDS;

const initialForm = {
  category_id: '',
  custom_category: '',
  title: '',
  description: '',
  location_name: '',
  klong: 'หมู่ 9',
  tambon: 'คลองห้า',
  amphoe: 'คลองหลวง',
  province: 'ปทุมธานี',
  latitude: '',
  longitude: '',
  reporter_name: '',
  reporter_phone: '',
};

function validateCoordPair(latVal, lngVal) {
  if (latVal === '' || lngVal === '') {
    return 'กรุณาระบุพิกัดละติจูดและลองจิจูดให้อยู่ในกรอบเขตหมู่ 9 ต.คลองห้า';
  }
  const latNum = Number(latVal);
  const lngNum = Number(lngVal);
  if (Number.isNaN(latNum) || Number.isNaN(lngNum)) {
    return 'รูปแบบพิกัดไม่ถูกต้อง';
  }
  if (!isInsideMoo9(latNum, lngNum)) {
    return `พิกัดอยู่นอกกรอบเขตหมู่ 9 ต.คลองห้า (Lat: ${MIN_LAT.toFixed(5)} ถึง ${MAX_LAT.toFixed(5)}, Lng: ${MIN_LNG.toFixed(5)} ถึง ${MAX_LNG.toFixed(5)})`;
  }
  return '';
}

function LocationPickerMap({ latitude, longitude, onPick, onOutOfBounds }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initLat =
      latitude !== '' && !Number.isNaN(Number(latitude)) ? Number(latitude) : M9_CENTER.lat;
    const initLng =
      longitude !== '' && !Number.isNaN(Number(longitude)) ? Number(longitude) : M9_CENTER.lng;

    const map = L.map(containerRef.current, {
      maxBounds: M9_BOUNDS,
      maxBoundsViscosity: 1.0,
      minZoom: 13,
    }).setView([initLat, initLng], 15);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    const boundaryBox = L.polygon(M9_BOX_POLYGON, {
      color: '#171717',
      weight: 2,
      fillColor: '#171717',
      fillOpacity: 0.08,
      interactive: false,
    }).addTo(map);

    map.on('click', (e) => {
      const latNum = e.latlng.lat;
      const lngNum = e.latlng.lng;
      if (!isInsideMoo9(latNum, lngNum)) {
        onOutOfBounds?.();
        return;
      }
      onPick(latNum.toFixed(8), lngNum.toFixed(8));
    });

    mapRef.current = map;

    return () => {
      map.removeLayer(boundaryBox);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const hasValidCoords =
      latitude !== '' &&
      longitude !== '' &&
      !Number.isNaN(Number(latitude)) &&
      !Number.isNaN(Number(longitude));

    if (!hasValidCoords) {
      if (markerRef.current) {
        map.removeLayer(markerRef.current);
        markerRef.current = null;
      }
      return;
    }

    const lat = Number(latitude);
    const lng = Number(longitude);

    if (!markerRef.current) {
      markerRef.current = L.marker([lat, lng]).addTo(map);
    } else {
      markerRef.current.setLatLng([lat, lng]);
    }
    map.setView([lat, lng], Math.max(map.getZoom() || 15, 15));
  }, [latitude, longitude]);

  return (
    <div
      ref={containerRef}
      className="z-0 mt-3 h-56 w-full overflow-hidden rounded-xl border border-neutral-200"
    />
  );
}

export default function ReportForm({ categories = [], complaints = [], onCreated }) {
  const [form, setForm] = useState(initialForm);
  const [reportImage, setReportImage] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdTicket, setCreatedTicket] = useState(null);
  const [duplicateAlert, setDuplicateAlert] = useState(null);
  const [zoneError, setZoneError] = useState('');
  const [coordError, setCoordError] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedRecentId, setCopiedRecentId] = useState(null);
  const [gpsLoading, setGpsLoading] = useState(false);

  const isCoordOutOfBounds = useMemo(() => {
    if (form.latitude === '' || form.longitude === '') return false;
    const latNum = Number(form.latitude);
    const lngNum = Number(form.longitude);
    if (Number.isNaN(latNum) || Number.isNaN(lngNum)) return true;
    return !isInsideMoo9(latNum, lngNum);
  }, [form.latitude, form.longitude]);

  const previewUrl = useMemo(() => {
    if (!reportImage) return null;
    return URL.createObjectURL(reportImage);
  }, [reportImage]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function notifyOutOfZone(customMessage) {
    const msg =
      customMessage ||
      'สามารถปักหมุดและแจ้งปัญหาได้เฉพาะในกรอบเขตหมู่ 9 ต.คลองห้า เท่านั้น';
    setZoneError(msg);
    setCoordError(msg);
    alert(msg);
  }

  function handleCoordChange(field, rawValue) {
    if (!/^-?\d*\.?\d*$/.test(rawValue)) return;

    const nextLat = field === 'latitude' ? rawValue : form.latitude;
    const nextLng = field === 'longitude' ? rawValue : form.longitude;

    setForm((prev) => ({ ...prev, [field]: rawValue }));

    if (
      nextLat !== '' &&
      nextLng !== '' &&
      !Number.isNaN(Number(nextLat)) &&
      !Number.isNaN(Number(nextLng))
    ) {
      const msg = isInsideMoo9(nextLat, nextLng)
        ? ''
        : validateCoordPair(nextLat, nextLng);
      setCoordError(msg);
      setZoneError(msg);
    } else {
      setCoordError('');
      setZoneError('');
    }
  }

  function handleCoordBlur() {
    if (form.latitude === '' && form.longitude === '') {
      setCoordError('');
      return;
    }
    const msg = validateCoordPair(form.latitude, form.longitude);
    setCoordError(msg);
    if (msg) setZoneError(msg);
  }

  function handleGetCurrentLocation() {
    if (!navigator.geolocation) {
      alert('เบราว์เซอร์นี้ไม่รองรับการดึงพิกัด GPS');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setGpsLoading(false);
        if (!isInsideMoo9(lat, lng)) {
          notifyOutOfZone();
          return;
        }
        setZoneError('');
        setCoordError('');
        setForm((prev) => ({
          ...prev,
          latitude: lat.toFixed(8),
          longitude: lng.toFixed(8),
        }));
      },
      (err) => {
        alert(`ดึงพิกัดไม่สำเร็จ: ${err.message}`);
        setGpsLoading(false);
      },
      { enableHighAccuracy: true }
    );
  }

  async function handleCopyTicket(code) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      alert(`รหัสตั๋ว: ${code}`);
    }
  }

  async function handleCopyRecentTicket(id, code) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedRecentId(id);
      setTimeout(() => setCopiedRecentId(null), 2000);
    } catch {
      alert(`รหัสตั๋ว: ${code}`);
    }
  }

  async function findDuplicateComplaint() {
    const sinceMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const sinceIso = new Date(sinceMs).toISOString();

    let query = supabase
      .from('complaints')
      .select('id, ticket_code, title, status, latitude, longitude, location_name, custom_category, created_at')
      .in('status', ['pending', 'in_progress'])
      .gte('created_at', sinceIso)
      .order('created_at', { ascending: false })
      .limit(30);

    if (form.category_id) {
      query = query.eq('category_id', Number(form.category_id));
    }

    const { data, error } = await query;
    const candidates =
      !error && Array.isArray(data) && data.length > 0
        ? data
        : complaints.filter((item) => {
            if (!['pending', 'in_progress'].includes(item.status)) return false;
            const createdMs = item.created_at ? new Date(item.created_at).getTime() : 0;
            if (createdMs && createdMs < sinceMs) return false;
            if (form.category_id && Number(item.category_id) !== Number(form.category_id)) {
              return false;
            }
            return true;
          });

    if (!candidates.length) return null;

    const latNum = form.latitude !== '' ? Number(form.latitude) : null;
    const lngNum = form.longitude !== '' ? Number(form.longitude) : null;

    if (latNum != null && lngNum != null && !Number.isNaN(latNum) && !Number.isNaN(lngNum)) {
      const near = candidates.find(
        (row) =>
          row.latitude != null &&
          row.longitude != null &&
          distanceMeters(latNum, lngNum, Number(row.latitude), Number(row.longitude)) <= 80
      );
      if (near) return near;
    }

    const locClean = form.location_name.trim().toLowerCase();
    if (locClean.length >= 4) {
      const sameLoc = candidates.find((row) =>
        String(row.location_name || '').toLowerCase().includes(locClean)
      );
      if (sameLoc) return sameLoc;
    }

    const customClean = form.custom_category.trim().toLowerCase();
    if (customClean) {
      const sameCustom = candidates.find(
        (row) => String(row.custom_category || '').toLowerCase() === customClean
      );
      if (sameCustom) return sameCustom;
    }

    return null;
  }

  async function saveComplaint() {
    const coordMsg = validateCoordPair(form.latitude, form.longitude);
    if (coordMsg) {
      notifyOutOfZone(coordMsg);
      return;
    }

    setSubmitting(true);
    try {
      const ticketCode = String(Math.floor(10000000 + Math.random() * 90000000));
      const uploadedUrl = reportImage
        ? await uploadComplaintImage(reportImage, 'evidence')
        : null;

      const payload = {
        ticket_code: ticketCode,
        category_id: form.category_id ? Number(form.category_id) : null,
        custom_category: form.custom_category.trim() || null,
        title: form.title.trim(),
        description: form.description.trim(),
        location_name: form.location_name.trim() || null,
        klong: 'หมู่ 9',
        tambon: 'คลองห้า',
        amphoe: 'คลองหลวง',
        province: 'ปทุมธานี',
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        image_path: uploadedUrl,
        reporter_name: form.reporter_name.trim(),
        reporter_phone: form.reporter_phone.trim(),
        reporter_device: navigator.userAgent,
        status: 'pending',
      };

      const { data, error } = await supabase
        .from('complaints')
        .insert([payload])
        .select('*, categories(category_name)')
        .single();

      if (error) throw error;

      const { error: notiError } = await supabase.from('notifications').insert([
        {
          target_role: 'receiver',
          category: 'new_complaint',
          title: `มีเหตุแจ้งปัญหาใหม่ (#${data.ticket_code})`,
          message: `${data.title}${data.location_name ? ` — ${data.location_name}` : ''}`,
          ref_id: String(data.ticket_code),
        },
      ]);
      if (notiError) {
        console.warn('Notification insert error:', notiError.message);
      }

      if (typeof notifyNewComplaint === 'function') {
        await notifyNewComplaint(data, data.categories?.category_name);
      }

      setCreatedTicket(data);
      setDuplicateAlert(null);
      setZoneError('');
      setCoordError('');
      setCopiedCode(false);
      setForm(initialForm);
      setReportImage(null);
      if (onCreated) await onCreated();
    } catch (err) {
      alert(err.message || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReportSubmit(e) {
    e.preventDefault();
    if (!form.title.trim() || !form.description.trim()) {
      alert('กรุณากรอกหัวข้อและรายละเอียดปัญหา');
      return;
    }

    if (!form.reporter_name.trim() || !form.reporter_phone.trim()) {
      alert('กรุณากรอกชื่อผู้แจ้งและเบอร์โทรศัพท์เพื่อยืนยันตัวตน');
      return;
    }

    const coordMsg = validateCoordPair(form.latitude, form.longitude);
    if (coordMsg) {
      notifyOutOfZone(coordMsg);
      return;
    }

    setSubmitting(true);
    try {
      const dup = await findDuplicateComplaint();
      if (dup) {
        setDuplicateAlert(dup);
        setSubmitting(false);
        return;
      }
    } catch {
      // หากเช็กเรื่องซ้ำไม่สำเร็จ ให้ดำเนินการบันทึกตามปกติ
    }

    await saveComplaint();
  }

  const recentComplaints = complaints.slice(0, 6);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-2xl border border-neutral-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-bold text-neutral-900">
          แบบฟอร์มแจ้งปัญหาชุมชน (หมู่ 9 ตำบลคลองห้า)
        </h2>

        {duplicateAlert && (
          <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div className="space-y-1.5 text-sm">
                <p className="font-bold">พบเรื่องใกล้เคียงที่กำลังดำเนินการอยู่</p>
                <p className="text-xs">
                  รหัสตั๋ว <strong className="font-mono">#{duplicateAlert.ticket_code}</strong> —{' '}
                  {duplicateAlert.title}
                  {duplicateAlert.location_name ? ` (${duplicateAlert.location_name})` : ''}
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleCopyTicket(duplicateAlert.ticket_code)}
                    className="rounded-lg border border-amber-700 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    คัดลอกรหัสตั๋วเดิม
                  </button>
                  <button
                    type="button"
                    disabled={submitting || isCoordOutOfBounds}
                    onClick={saveComplaint}
                    className="rounded-lg bg-amber-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-900 disabled:opacity-50"
                  >
                    {submitting ? 'กำลังส่ง...' : 'ยืนยันส่งแยก (คนละจุด)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDuplicateAlert(null)}
                    className="rounded-lg px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-amber-100"
                  >
                    ยกเลิก
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {createdTicket && (
          <div className="mb-6 rounded-xl border border-neutral-900 bg-neutral-50 p-4 text-neutral-900">
            <p className="font-semibold">บันทึกเรื่องร้องเรียนสำเร็จ</p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-neutral-700">
              <span>รหัสติดตามเรื่องของคุณคือ:</span>
              <span className="rounded border border-neutral-300 bg-white px-2.5 py-0.5 font-mono text-base font-bold text-neutral-900 select-all">
                {createdTicket.ticket_code}
              </span>
              <button
                type="button"
                onClick={() => handleCopyTicket(createdTicket.ticket_code)}
                className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 bg-white px-2.5 py-1 text-xs font-medium text-neutral-800 hover:bg-neutral-100"
              >
                {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedCode ? 'คัดลอกแล้ว' : 'คัดลอก'}
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleReportSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                หมวดหมู่ปัญหา
              </label>
              <select
                value={form.category_id}
                onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
              >
                <option value="">-- เลือกหมวดหมู่ --</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.category_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                หมวดหมู่อื่นๆ (ระบุเองหากไม่อยู่ในรายการ)
              </label>
              <input
                type="text"
                value={form.custom_category}
                onChange={(e) => setForm({ ...form, custom_category: e.target.value })}
                placeholder="เช่น ต้นไม้กีดขวางทาง"
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-neutral-700">หัวข้อเรื่อง *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="เช่น ไฟทางมืดมาก / ถนนเป็นหลุม"
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-neutral-700">
              รายละเอียดปัญหา *
            </label>
            <textarea
              rows={3}
              required
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="อธิบายรายละเอียดเพิ่มเติม..."
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                ชื่อสถานที่เกิดเหตุ
              </label>
              <input
                type="text"
                value={form.location_name}
                onChange={(e) => setForm({ ...form, location_name: e.target.value })}
                placeholder="เช่น ปากซอยวัด / หน้าโรงเรียน"
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                หมู่ / คลอง / ซอย (ล็อกขอบเขต)
              </label>
              <input
                type="text"
                value={form.klong}
                readOnly
                className="w-full cursor-not-allowed rounded-lg border border-neutral-300 bg-neutral-100 px-3 py-2 text-sm text-neutral-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">ตำบล/แขวง</label>
              <input
                type="text"
                value={form.tambon}
                readOnly
                className="w-full cursor-not-allowed rounded-lg border border-neutral-300 bg-neutral-100 px-3 py-2 text-sm text-neutral-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">อำเภอ/เขต</label>
              <input
                type="text"
                value={form.amphoe}
                readOnly
                className="w-full cursor-not-allowed rounded-lg border border-neutral-300 bg-neutral-100 px-3 py-2 text-sm text-neutral-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">จังหวัด</label>
              <input
                type="text"
                value={form.province}
                readOnly
                className="w-full cursor-not-allowed rounded-lg border border-neutral-300 bg-neutral-100 px-3 py-2 text-sm text-neutral-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-neutral-700">
                พิกัดตำแหน่ง (Latitude / Longitude) — ปักหมุดและกรอกได้เฉพาะในกรอบเขตหมู่ 9
              </span>
              <button
                type="button"
                onClick={handleGetCurrentLocation}
                disabled={gpsLoading}
                className="flex items-center gap-1 rounded-lg bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800"
              >
                <MapPin className="h-3.5 w-3.5" />
                {gpsLoading ? 'กำลังดึงพิกัด...' : 'ดึงพิกัดปัจจุบัน'}
              </button>
            </div>
            {(zoneError || coordError) && (
              <p className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700">
                {coordError || zoneError}
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                inputMode="decimal"
                value={form.latitude}
                onChange={(e) => handleCoordChange('latitude', e.target.value)}
                onBlur={handleCoordBlur}
                placeholder={`Latitude (เช่น ${M9_CENTER.lat.toFixed(6)})`}
                className={`w-full rounded-lg border bg-white px-3 py-2 text-sm focus:outline-none ${
                  isCoordOutOfBounds
                    ? 'border-red-500 focus:border-red-600'
                    : 'border-neutral-300 focus:border-neutral-900'
                }`}
              />
              <input
                type="text"
                inputMode="decimal"
                value={form.longitude}
                onChange={(e) => handleCoordChange('longitude', e.target.value)}
                onBlur={handleCoordBlur}
                placeholder={`Longitude (เช่น ${M9_CENTER.lng.toFixed(6)})`}
                className={`w-full rounded-lg border bg-white px-3 py-2 text-sm focus:outline-none ${
                  isCoordOutOfBounds
                    ? 'border-red-500 focus:border-red-600'
                    : 'border-neutral-300 focus:border-neutral-900'
                }`}
              />
            </div>

            <LocationPickerMap
              latitude={form.latitude}
              longitude={form.longitude}
              onPick={(lat, lng) => {
                setZoneError('');
                setCoordError('');
                setForm((prev) => ({ ...prev, latitude: lat, longitude: lng }));
              }}
              onOutOfBounds={() => notifyOutOfZone()}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                ชื่อผู้แจ้ง * (ต้องระบุตัวตน — คนนอกแจ้งได้)
              </label>
              <input
                type="text"
                required
                value={form.reporter_name}
                onChange={(e) => setForm({ ...form, reporter_name: e.target.value })}
                placeholder="กรุณากรอกชื่อ-นามสกุล"
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                เบอร์โทรศัพท์ * (9-10 หลัก)
              </label>
              <input
                type="tel"
                required
                pattern="[0-9]{9,10}"
                value={form.reporter_phone}
                onChange={(e) => setForm({ ...form, reporter_phone: e.target.value })}
                placeholder="เช่น 0812345678"
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-neutral-700">
              แนบรูปภาพหลักฐาน
            </label>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setReportImage(e.target.files?.[0] || null)}
              className="block w-full text-xs text-neutral-600 file:mr-4 file:rounded-lg file:border file:border-neutral-300 file:bg-neutral-100 file:px-3.5 py-1.5 file:text-xs file:font-medium file:text-neutral-800 hover:file:bg-neutral-200"
            />

            {previewUrl && (
              <div className="mt-3 flex items-start gap-3 rounded-xl border border-neutral-200 bg-neutral-50 p-3">
                <img
                  src={previewUrl}
                  alt="ตัวอย่างรูปหลักฐาน"
                  className="h-24 w-32 rounded-lg border border-neutral-200 object-cover"
                />
                <button
                  type="button"
                  onClick={() => setReportImage(null)}
                  className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 bg-white px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  ลบรูปที่เลือก
                </button>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || isCoordOutOfBounds}
            className="w-full rounded-xl bg-neutral-900 py-3 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-50"
          >
            {submitting ? 'กำลังตรวจสอบและส่งข้อมูล...' : 'ส่งเรื่องร้องเรียน'}
          </button>
        </form>
      </div>

      {/* รายการเรื่องร้องเรียนล่าสุด */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-6">
        <h3 className="mb-3 text-base font-bold text-neutral-900">รายการแจ้งปัญหาล่าสุด</h3>
        {recentComplaints.length === 0 ? (
          <p className="text-sm text-neutral-500">ยังไม่มีรายการแจ้งปัญหาในระบบ</p>
        ) : (
          <div className="divide-y divide-neutral-200">
            {recentComplaints.map((item) => {
              const isCopied = copiedRecentId === item.id;
              return (
                <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyRecentTicket(item.id, item.ticket_code)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-neutral-50 px-2 py-0.5 font-mono text-xs font-semibold text-neutral-700 transition hover:border-neutral-400 hover:bg-neutral-100 select-text"
                        title="คลิกเพื่อคัดลอกรหัส 8 หลัก"
                      >
                        <span>#{item.ticket_code}</span>
                        {isCopied ? (
                          <>
                            <Check className="h-3 w-3 text-neutral-900" />
                            <span className="font-sans text-[11px] text-neutral-900">
                              คัดลอกแล้ว
                            </span>
                          </>
                        ) : (
                          <Copy className="h-3 w-3 text-neutral-500" />
                        )}
                      </button>
                      <span className="text-sm font-semibold text-neutral-900">{item.title}</span>
                    </div>
                    <p className="mt-1 text-xs text-neutral-500">
                      {item.categories?.category_name || item.custom_category || '-'} •{' '}
                      {item.location_name || '-'}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      STATUS_META[item.status]?.badge || 'bg-neutral-100'
                    }`}
                  >
                    {STATUS_META[item.status]?.label || item.status}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}