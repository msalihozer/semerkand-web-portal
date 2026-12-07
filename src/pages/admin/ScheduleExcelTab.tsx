import React, { useState } from 'react';
import {
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  Plus,
  Trash2,
  Edit3,
  Clock,
  AlertCircle,
  Save,
  X,
} from 'lucide-react';
import { ChannelId, ScheduleEntry } from '../../types';
import { apiFetch } from '../../utils/api';

const DAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];

interface Props {
  channelId: ChannelId;
  channelName: string;
  weekTitle: string;
  schedules: ScheduleEntry[];
  onRefresh: () => void;
  onNotify: (msg: string) => void;
}

export const ScheduleExcelTab: React.FC<Props> = ({
  channelId,
  channelName,
  weekTitle,
  schedules,
  onRefresh,
  onNotify,
}) => {
  const [selectedDay, setSelectedDay] = useState(0);
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<{
    sheetNames: string[];
    selectedSheet: string;
    weekTitle: string;
    totalEntries: number;
    entries: ScheduleEntry[];
  } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customWeekTitle, setCustomWeekTitle] = useState(weekTitle);

  // Manual slot form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState({
    dayIndex: 0,
    dateStr: '',
    startTime: '12:00',
    endTime: '13:00',
    title: '',
    subtitle: '',
    categoryName: 'Dini Programlar',
    color: '#0F9EA8',
  });

  const isWay = channelId === 'way';

  const handleExcelSelect = async (file: File, sheetName?: string) => {
    setExcelFile(file);
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      if (sheetName) fd.append('sheetName', sheetName);
      const res = await apiFetch<any>(
        `/api/admin/${channelId}/schedule/excel-preview`,
        { method: 'POST', body: fd },
        true
      );
      setPreview(res);
      setCustomWeekTitle(res.weekTitle || weekTitle);
    } catch (err: any) {
      setError(err.message || 'Excel okunamadı.');
    } finally {
      setUploading(false);
    }
  };

  const handleCommitExcel = async () => {
    if (!preview) return;
    setCommitting(true);
    setError(null);
    try {
      await apiFetch(
        `/api/admin/${channelId}/schedule/excel-commit`,
        {
          method: 'POST',
          body: JSON.stringify({
            weekTitle: customWeekTitle,
            entries: preview.entries,
            replaceExisting: true,
          }),
        },
        true
      );
      onNotify(`${channelName} için ${preview.entries.length} yayın kaydı Excel'den başarıyla aktarıldı!`);
      setPreview(null);
      setExcelFile(null);
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'İçe aktarma başarısız.');
    } finally {
      setCommitting(false);
    }
  };

  const openAddForm = () => {
    setEditingId(null);
    const daySample = schedules.find((s) => s.dayIndex === selectedDay);
    setForm({
      dayIndex: selectedDay,
      dateStr: daySample?.dateStr || '',
      startTime: '12:00',
      endTime: '13:00',
      title: '',
      subtitle: '',
      categoryName: 'Dini Programlar',
      color: isWay ? '#14B8A6' : '#0F9EA8',
    });
    setFormOpen(true);
  };

  const openEditForm = (slot: ScheduleEntry) => {
    setEditingId(slot.id);
    setForm({
      dayIndex: slot.dayIndex,
      dateStr: slot.dateStr,
      startTime: slot.startTime,
      endTime: slot.endTime,
      title: slot.title,
      subtitle: slot.subtitle,
      categoryName: slot.categoryName,
      color: slot.color,
    });
    setFormOpen(true);
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingId) {
        await apiFetch(
          `/api/admin/${channelId}/schedules/${editingId}`,
          { method: 'PUT', body: JSON.stringify(form) },
          true
        );
        onNotify('Yayın akışı kaydı güncellendi.');
      } else {
        await apiFetch(
          `/api/admin/${channelId}/schedules`,
          { method: 'POST', body: JSON.stringify(form) },
          true
        );
        onNotify('Yeni yayın akışı kaydı eklendi.');
      }
      setFormOpen(false);
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDeleteSlot = async (id: string) => {
    if (!window.confirm('Bu yayın kaydını silmek istediğinize emin misiniz?')) return;
    await apiFetch(`/api/admin/${channelId}/schedules/${id}`, { method: 'DELETE' }, true);
    onNotify('Yayın kaydı silindi.');
    onRefresh();
  };

  const dayEntries = schedules.filter((s) => s.dayIndex === selectedDay);

  return (
    <div className="space-y-6">
      {/* EXCEL UPLOAD CARD */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-11 w-11 items-center justify-center rounded-xl text-white ${
                isWay ? 'bg-[#0E3147]' : 'bg-[#0F9EA8]'
              }`}
            >
              <FileSpreadsheet className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                Excel’den Haftalık Yayın Akışı Yükle ({channelName})
              </h2>
              <p className="text-xs text-slate-500">
                <code className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">
                  2-8 KASIM 2026 AKIŞ.xlsx
                </code>{' '}
                formatındaki 30 dakikalık veya AKIŞ çalışma sayfalarını otomatik ayrıştırır.
              </p>
            </div>
          </div>
        </div>

        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-semibold text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-6 py-8 text-center transition hover:border-[#0F9EA8] hover:bg-cyan-50/30">
          <Upload className="h-8 w-8 text-[#0F9EA8] mb-2" />
          <span className="text-sm font-bold text-slate-800">
            {uploading
              ? 'Excel dosyası analiz ediliyor...'
              : excelFile
                ? `Seçili dosya: ${excelFile.name}`
                : '.xlsx Excel Yayın Akışı Dosyasını Seçin veya Sürükleyin'}
          </span>
          <span className="mt-1 text-xs text-slate-500">
            Yalnızca aktif kanal ({channelName}) haftalık akışına aktarılır
          </span>
          <input
            type="file"
            accept=".xlsx"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleExcelSelect(f);
            }}
          />
        </label>

        {/* EXCEL PREVIEW BEFORE COMMIT */}
        {preview && (
          <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{preview.totalEntries} yayın bloğu başarıyla okundu!</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <label className="text-xs font-bold text-slate-700">
                    Sayfa Seç:
                    <select
                      value={preview.selectedSheet}
                      onChange={(e) => excelFile && handleExcelSelect(excelFile, e.target.value)}
                      className="ml-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold"
                    >
                      {preview.sheetNames.map((sn) => (
                        <option key={sn} value={sn}>
                          {sn}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-bold text-slate-700">
                    Hafta Başlığı:
                    <input
                      value={customWeekTitle}
                      onChange={(e) => setCustomWeekTitle(e.target.value)}
                      className="ml-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold w-56"
                    />
                  </label>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPreview(null)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700"
                >
                  İptal
                </button>
                <button
                  onClick={handleCommitExcel}
                  disabled={committing}
                  className={`rounded-xl px-5 py-2.5 text-xs font-extrabold text-white shadow-md ${
                    isWay ? 'bg-[#0E3147] hover:bg-[#144360]' : 'bg-[#0F9EA8] hover:bg-[#0B838C]'
                  }`}
                >
                  {committing
                    ? 'Kaydediliyor...'
                    : `${channelName} Kanalına Aktar (${preview.totalEntries} Kayıt)`}
                </button>
              </div>
            </div>

            {/* Preview first 12 parsed items */}
            <div className="mt-4 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-100 text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Gün</th>
                    <th className="px-3 py-2">Saat</th>
                    <th className="px-3 py-2">Program</th>
                    <th className="px-3 py-2">Detay / Konuk</th>
                    <th className="px-3 py-2">Kuşak</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {preview.entries.slice(0, 35).map((item, i) => (
                    <tr key={i} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-semibold whitespace-nowrap">
                        {item.dayName} <span className="text-slate-400">{item.dateStr}</span>
                      </td>
                      <td className="px-3 py-2 font-bold tabular-nums whitespace-nowrap">
                        {item.startTime}–{item.endTime}
                      </td>
                      <td className="px-3 py-2 font-bold text-slate-900">{item.title}</td>
                      <td className="px-3 py-2 text-slate-600">{item.subtitle || '—'}</td>
                      <td className="px-3 py-2">
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                          style={{ backgroundColor: item.color }}
                        >
                          {item.categoryName}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* CURRENT WEEKLY SCHEDULE MANAGER */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              Mevcut Haftalık Yayın Akışı — {weekTitle}
            </h3>
            <p className="text-xs text-slate-500">
              Toplam {schedules.length} kayıt • Günü seçip tek tek düzenleyebilir veya yeni satır ekleyebilirsiniz.
            </p>
          </div>
          <button
            onClick={openAddForm}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
          >
            <Plus className="h-4 w-4" /> Yeni Yayın Saati Ekle
          </button>
        </div>

        {/* Day Tabs */}
        <div className="mb-5 flex flex-wrap gap-1.5">
          {DAYS.map((day, idx) => {
            const count = schedules.filter((s) => s.dayIndex === idx).length;
            return (
              <button
                key={day}
                onClick={() => setSelectedDay(idx)}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  selectedDay === idx
                    ? isWay
                      ? 'bg-[#0E3147] text-white'
                      : 'bg-[#0F9EA8] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {day} ({count})
              </button>
            );
          })}
        </div>

        {/* Manual Slot Modal / Form */}
        {formOpen && (
          <form
            onSubmit={handleSaveSlot}
            className="mb-5 rounded-2xl border border-amber-200 bg-amber-50/50 p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-extrabold text-slate-900">
                {editingId ? 'Yayın Kaydını Düzenle' : 'Yeni Yayın Kaydı Ekle'}
              </h4>
              <button type="button" onClick={() => setFormOpen(false)} className="text-slate-500">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <select
                value={form.dayIndex}
                onChange={(e) => setForm({ ...form, dayIndex: Number(e.target.value) })}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
              >
                {DAYS.map((d, i) => (
                  <option key={d} value={i}>
                    {d}
                  </option>
                ))}
              </select>
              <input
                type="time"
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
              />
              <input
                type="time"
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
              />
              <input
                value={form.dateStr}
                onChange={(e) => setForm({ ...form, dateStr: e.target.value })}
                placeholder="Tarih (02.11.2026)"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Program Adı *"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
              />
              <input
                value={form.subtitle}
                onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                placeholder="Alt Başlık / Konuk / Bölüm"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <div className="flex gap-2">
                <input
                  value={form.categoryName}
                  onChange={(e) => setForm({ ...form, categoryName: e.target.value })}
                  placeholder="Kategori"
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <input
                  type="color"
                  value={form.color}
                  onChange={(e) => setForm({ ...form, color: e.target.value })}
                  className="h-9 w-11 rounded-lg border border-slate-300 bg-white p-1"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white"
              >
                <Save className="h-3.5 w-3.5" /> Kaydet
              </button>
            </div>
          </form>
        )}

        {/* Day Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Saat Aralığı</th>
                <th className="px-4 py-2.5">Program</th>
                <th className="px-4 py-2.5">Detay / Konuk</th>
                <th className="px-4 py-2.5">Kuşak</th>
                <th className="px-4 py-2.5 text-right">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dayEntries.map((slot) => (
                <tr key={slot.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-extrabold tabular-nums whitespace-nowrap">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      {slot.startTime} – {slot.endTime}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-bold text-slate-900">{slot.title}</td>
                  <td className="px-4 py-2.5 text-slate-600">{slot.subtitle || '—'}</td>
                  <td className="px-4 py-2.5">
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[10px] font-bold text-white"
                      style={{ backgroundColor: slot.color }}
                    >
                      {slot.categoryName}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    <button
                      onClick={() => openEditForm(slot)}
                      className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-200"
                      title="Düzenle"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => handleDeleteSlot(slot.id)}
                      className="ml-1 rounded-lg p-1.5 text-rose-600 hover:bg-rose-100"
                      title="Sil"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
