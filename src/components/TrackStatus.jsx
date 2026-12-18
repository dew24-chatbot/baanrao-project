import React, { useState } from 'react';
import { Search } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { STATUS_META } from '../constants/complaintMeta';
import BeforeAfterGallery from './BeforeAfterGallery';

export default function TrackStatus() {
  const [ticketQuery, setTicketQuery] = useState('');
  const [result, setResult] = useState(null);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSearch(e) {
    e.preventDefault();
    const code = ticketQuery.trim().replace(/^#/, '');
    if (!code) return;

    setLoading(true);
    setSearched(true);
    try {
      const { data, error } = await supabase
        .from('complaints')
        .select('*, categories(category_name)')
        .eq('ticket_code', code)
        .maybeSingle();

      if (error) throw error;
      setResult(data || null);
    } catch (err) {
      alert(`ค้นหาไม่สำเร็จ: ${err.message}`);
      setResult(null);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-2xl border border-neutral-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-bold text-neutral-900">ติดตามสถานะเรื่องร้องเรียน</h2>
        <form onSubmit={handleSearch} className="flex flex-wrap gap-2">
          <input
            type="text"
            value={ticketQuery}
            onChange={(e) => setTicketQuery(e.target.value)}
            placeholder="กรอกรหัสติดตาม 8 หลัก เช่น 54654253"
            className="min-w-[220px] flex-1 rounded-xl border border-neutral-300 px-3.5 py-2.5 text-sm focus:border-neutral-900 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-50"
          >
            <Search className="h-4 w-4" />
            {loading ? 'กำลังค้นหา...' : 'ค้นหาสถานะ'}
          </button>
        </form>
      </div>

      {searched && !loading && !result && (
        <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-500">
          ไม่พบรหัสเรื่องร้องเรียนที่ระบุ กรุณาตรวจสอบรหัส 8 หลักอีกครั้ง
        </div>
      )}

      {result && (
        <div className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded border border-neutral-300 bg-neutral-100 px-2 py-0.5 font-mono text-xs font-bold">
                  #{result.ticket_code}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    STATUS_META[result.status]?.badge || 'bg-neutral-100'
                  }`}
                >
                  {STATUS_META[result.status]?.label || result.status}
                </span>
              </div>
              <h3 className="mt-2 text-lg font-bold text-neutral-900">{result.title}</h3>
              <p className="mt-1 text-sm text-neutral-600">{result.description}</p>
              <p className="mt-2 text-xs text-neutral-500">
                หมวดหมู่: {result.categories?.category_name || result.custom_category || '-'} |
                สถานที่: {result.location_name || '-'} | วันที่แจ้ง:{' '}
                {result.created_at ? new Date(result.created_at).toLocaleString('th-TH') : '-'}
              </p>
            </div>
          </div>

          <BeforeAfterGallery
            beforeImage={result.image_path}
            afterImage={result.progress_image}
            notes={result.progress_notes}
            emptyAfterText="รอเจ้าหน้าที่อัปโหลดรูปหลังแก้ไข"
            compact
          />
        </div>
      )}
    </div>
  );
}