'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Megaphone,
  Search,
  ThumbsUp,
  MapPin,
  CheckCircle2,
  Send,
  RefreshCw,
} from '@/components/icons';
import { createClient } from '@/lib/supabase/client';
import { SmartSearchInput } from '@/components/SmartSearchInput';
import { fuzzyMatchFields } from '@/lib/smartSearch';

type AspirationStatus = 'diajukan' | 'ditinjau' | 'dijadwalkan' | 'direalisasikan';

interface AspirationRow {
  id: string;
  user_id: string | null;
  author_name: string;
  title: string;
  description: string;
  category: string;
  region: string;
  status: AspirationStatus;
  dlh_response: string | null;
  votes_count: number;
  created_at: string;
}

const STATUS_META: Record<AspirationStatus, { label: string; cls: string }> = {
  diajukan: { label: 'Diajukan', cls: 'bg-slate-100 text-slate-700' },
  ditinjau: { label: 'Ditinjau DLH', cls: 'bg-amber-50 text-amber-700' },
  dijadwalkan: { label: 'Dijadwalkan', cls: 'bg-sky-50 text-sky-700' },
  direalisasikan: { label: 'Direalisasikan', cls: 'bg-emerald-50 text-emerald-700' },
};

export default function AspirasiAdminPage() {
  const [items, setItems] = useState<AspirationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AspirationStatus>('all');
  const [selected, setSelected] = useState<AspirationRow | null>(null);
  const [nextStatus, setNextStatus] = useState<AspirationStatus>('ditinjau');
  const [responseText, setResponseText] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchAspirations = async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const { data } = await supabase
        .from('aspirations')
        .select('*')
        .order('votes_count', { ascending: false })
        .order('created_at', { ascending: false });
      setItems((data as AspirationRow[]) || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAspirations();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim();
    return items.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return fuzzyMatchFields(q, [
        item.title,
        item.description,
        item.category,
        item.region,
        item.author_name,
      ]).matched;
    });
  }, [items, search, statusFilter]);

  const openEditor = (row: AspirationRow) => {
    setSelected(row);
    setNextStatus(row.status);
    setResponseText(row.dlh_response || '');
  };

  const handleSaveResponse = async () => {
    if (!selected || saving) return;
    setSaving(true);
    try {
      const supabase = createClient();
      await supabase
        .from('aspirations')
        .update({
          status: nextStatus,
          dlh_response: responseText.trim() || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', selected.id);

      if (selected.user_id) {
        await supabase.from('notifications').insert({
          user_id: selected.user_id,
          target_role: 'citizen',
          type: 'info',
          title: `Aspirasi ${STATUS_META[nextStatus].label}`,
          message:
            responseText.trim() ||
            `Status aspirasi "${selected.title}" diperbarui menjadi ${STATUS_META[nextStatus].label}.`,
          is_read: false,
        });
      }

      setSelected(null);
      await fetchAspirations();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink-primary flex items-center gap-2.5">
            <Megaphone className="text-primary" size={24} />
            Aspirasi Warga
          </h1>
          <p className="text-sm text-ink-secondary mt-0.5">
            Kelola usulan lingkungan prioritas dan berikan tanggapan resmi DLH.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchAspirations}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-surface-border text-sm font-semibold text-ink-primary hover:bg-slate-50 cursor-pointer self-start"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          Muat Ulang
        </button>
      </div>

      {/* Filter & Search */}
      <div className="bg-white rounded-2xl border border-surface-border p-4 flex flex-col md:flex-row gap-2.5 md:items-center">
        <SmartSearchInput
          value={search}
          onChange={setSearch}
          placeholder="Cari judul aspirasi, wilayah, atau pengusul..."
          scope="aspirasi"
          className="relative flex-1 min-w-0"
          inputClassName="w-full pl-9 pr-8 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm focus:bg-white focus:outline-none focus:border-[#0076F8]"
          totalMatches={filtered.length}
          corpusTerms={items.map((i) => i.region)}
          suggestions={filtered.slice(0, 6).map((item) => ({
            label: item.title,
            sublabel: `${item.category} · ${item.region}`,
            value: item.title,
          }))}
        />
        <div className="flex flex-wrap gap-2 shrink-0">
          {(['all', 'diajukan', 'ditinjau', 'dijadwalkan', 'direalisasikan'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-primary text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st === 'all' ? 'Semua' : STATUS_META[st].label}
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-surface-border p-12 text-center text-sm text-ink-secondary">
          Memuat data aspirasi warga...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-surface-border p-12 text-center text-sm text-ink-secondary">
          Belum ada aspirasi yang sesuai filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((item) => {
            const meta = STATUS_META[item.status] || STATUS_META.diajukan;
            return (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-surface-border p-5 flex flex-col justify-between gap-4 hover:shadow-sm transition-shadow"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-primary text-xs font-semibold">
                        {item.category}
                      </span>
                      <span className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${meta.cls}`}>
                        {meta.label}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold">
                      <ThumbsUp size={13} className="text-primary" />
                      {item.votes_count}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-ink-primary leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-sm text-ink-secondary leading-relaxed">
                    {item.description}
                  </p>

                  {item.dlh_response && (
                    <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-100 text-xs text-blue-900">
                      <span className="font-bold block mb-0.5">Tanggapan DLH:</span>
                      {item.dlh_response}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 text-xs text-ink-secondary truncate">
                    <MapPin size={13} className="shrink-0" />
                    <span className="truncate">
                      {item.region} • {item.author_name}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEditor(item)}
                    className="px-3.5 py-1.5 rounded-xl bg-blue-50 text-primary text-xs font-bold hover:bg-primary hover:text-white transition-colors cursor-pointer shrink-0"
                  >
                    Tanggapi
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Tanggapan DLH */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <h2 className="text-lg font-bold text-ink-primary">
              Tanggapi Aspirasi Warga
            </h2>
            <p className="text-sm font-semibold text-slate-700">{selected.title}</p>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1.5">
                Status Tindak Lanjut
              </label>
              <select
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value as AspirationStatus)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-medium focus:bg-white focus:outline-none focus:border-[#0076F8]"
              >
                <option value="diajukan">Diajukan</option>
                <option value="ditinjau">Ditinjau DLH</option>
                <option value="dijadwalkan">Dijadwalkan</option>
                <option value="direalisasikan">Direalisasikan</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1.5">
                Tanggapan Resmi DLH (Tampil di Aplikasi Warga)
              </label>
              <textarea
                rows={4}
                value={responseText}
                onChange={(e) => setResponseText(e.target.value)}
                placeholder="Tulis rencana tindak lanjut atau hasil realisasi DLH..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm focus:outline-none focus:border-primary"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold hover:bg-slate-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveResponse}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
              >
                {saving ? <RefreshCw size={14} className="animate-spin" /> : <Send size={14} />}
                Simpan & Kirim Notifikasi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
