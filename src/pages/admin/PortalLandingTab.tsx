import React, { useEffect, useState } from 'react';
import {
  Save,
  Upload,
  Sparkles,
  Image as ImageIcon,
  Type,
  Palette,
  Plus,
  X,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import { ChannelId, PortalLandingConfig, PortalSideConfig } from '../../types';
import { apiFetch } from '../../utils/api';

async function uploadMediaFile(file: File): Promise<string> {
  const fd = new FormData();
  fd.append('file', file);
  const res = await apiFetch<{ url: string }>('/api/admin/upload', { method: 'POST', body: fd }, true);
  return res.url;
}

interface Props {
  activeChannel: ChannelId;
  onNotify: (msg: string) => void;
}

export const PortalLandingTab: React.FC<Props> = ({ activeChannel, onNotify }) => {
  const [config, setConfig] = useState<PortalLandingConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingSide, setEditingSide] = useState<ChannelId>(activeChannel);
  const [newTag, setNewTag] = useState('');
  const [uploadingField, setUploadingField] = useState<string | null>(null);

  useEffect(() => {
    setEditingSide(activeChannel);
  }, [activeChannel]);

  useEffect(() => {
    setLoading(true);
    apiFetch<PortalLandingConfig>('/api/admin/portal-landing', {}, true)
      .then(setConfig)
      .finally(() => setLoading(false));
  }, []);

  if (loading || !config) {
    return (
      <div className="rounded-2xl bg-white p-12 text-center text-sm font-semibold text-slate-500 shadow-sm">
        Giriş ekranı ayarları yükleniyor...
      </div>
    );
  }

  const side: PortalSideConfig = config[editingSide];
  const isWaySide = editingSide === 'way';

  const updateSide = (patch: Partial<PortalSideConfig>) => {
    setConfig((prev) =>
      prev
        ? {
            ...prev,
            [editingSide]: {
              ...prev[editingSide],
              ...patch,
            },
          }
        : prev
    );
  };

  const handleUpload = async (field: 'logoUrl' | 'watermarkLogoUrl' | 'backgroundImageUrl' | 'centerLogoUrl', file: File) => {
    setUploadingField(field);
    try {
      const url = await uploadMediaFile(file);
      if (field === 'centerLogoUrl') {
        setConfig((prev) => (prev ? { ...prev, centerLogoUrl: url } : prev));
      } else {
        updateSide({ [field]: url });
      }
      onNotify('Görsel başarıyla yüklendi. Kaydet butonuna basarak yayınlayabilirsiniz.');
    } finally {
      setUploadingField(null);
    }
  };

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSaving(true);
    try {
      const updated = await apiFetch<PortalLandingConfig>(
        '/api/admin/portal-landing',
        { method: 'PUT', body: JSON.stringify(config) },
        true
      );
      setConfig(updated);
      onNotify('Çapraz giriş ekranı görselleri, logoları ve yazıları kaydedildi!');
    } finally {
      setSaving(false);
    }
  };

  const addTag = () => {
    if (!newTag.trim()) return;
    updateSide({ tags: [...(side.tags || []), newTag.trim()] });
    setNewTag('');
  };

  const removeTag = (idx: number) => {
    updateSide({ tags: (side.tags || []).filter((_, i) => i !== idx) });
  };

  const hdGrad = `linear-gradient(135deg, ${config.hd.gradientFrom} 0%, ${config.hd.gradientTo} 100%)`;
  const wayGrad = `linear-gradient(225deg, ${config.way.gradientFrom} 0%, ${config.way.gradientTo} 100%)`;

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Top Action Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#0F9EA8] to-amber-400 text-white shadow">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              Çapraz Giriş Ekranı Yönetimi (/)
            </h2>
            <p className="text-xs text-slate-500">
              Açılış ekranındaki arka plan görsellerini, logoları, filigranları, renkleri, etiketleri ve tüm yazıları buradan değiştirebilirsiniz.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <span>Giriş Ekranını Aç</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0F9EA8] px-5 py-2.5 text-xs font-extrabold text-white shadow hover:bg-[#0B858E] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Kaydediliyor...' : 'Değişiklikleri Yayınla'}</span>
          </button>
        </div>
      </div>

      {/* LIVE MINI DIAGONAL PREVIEW */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Canlı Çapraz Önizleme (Düzenlemek için sağ veya sol tarafa tıklayın)
          </span>
          <span className="text-[11px] font-bold text-[#0F9EA8]">
            Düzenlenen Taraf: {isWaySide ? 'SAĞ PANEL (SEMERKAND WAY)' : 'SOL PANEL (SEMERKAND HD)'}
          </span>
        </div>

        <div className="relative h-64 w-full overflow-hidden rounded-2xl bg-[#06131C] text-white select-none shadow-inner">
          {/* Top bar preview */}
          <div className="pointer-events-none absolute left-3 top-3 z-30 rounded-full bg-black/45 px-3 py-1 text-[9px] font-bold tracking-widest uppercase">
            {config.portalBadgeText}
          </div>

          {/* Left HD Half */}
          <div
            onClick={() => setEditingSide('hd')}
            style={{
              clipPath: 'polygon(0 0, 56% 0, 44% 100%, 0 100%)',
              backgroundImage: hdGrad,
            }}
            className={`absolute inset-0 z-10 cursor-pointer transition ${
              editingSide === 'hd' ? 'ring-inset ring-4 ring-amber-400/70' : 'opacity-90 hover:opacity-100'
            }`}
          >
            {config.hd.backgroundImageUrl && (
              <>
                <img
                  src={config.hd.backgroundImageUrl}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <div
                  className="absolute inset-0"
                  style={{
                    backgroundImage: hdGrad,
                    opacity: (config.hd.backgroundOverlayOpacity ?? 72) / 100,
                  }}
                />
              </>
            )}
            {config.hd.watermarkLogoUrl && (
              <img
                src={config.hd.watermarkLogoUrl}
                alt=""
                className="pointer-events-none absolute left-4 top-4 h-52 w-auto"
                style={{ opacity: (config.hd.watermarkOpacity ?? 12) / 100 }}
              />
            )}
            <div className="relative z-10 flex h-full flex-col justify-center px-6 max-w-[52%]">
              <span className="text-[9px] font-bold text-amber-300 uppercase">{config.hd.eyebrow}</span>
              <div className="flex items-center gap-2 mt-1">
                {config.hd.logoUrl && (
                  <img src={config.hd.logoUrl} alt="" className="h-9 w-auto object-contain" />
                )}
                <span className="text-lg font-extrabold">
                  {config.hd.titleMain} <span className="text-amber-300">{config.hd.titleAccent}</span>
                </span>
              </div>
              <p className="mt-1 text-[11px] italic text-cyan-50/90 line-clamp-1">{config.hd.tagline}</p>
              <div className="mt-3 flex gap-1.5">
                <span className="rounded-md bg-amber-400 px-2.5 py-1 text-[10px] font-extrabold text-slate-950">
                  {config.hd.enterButtonText}
                </span>
                <span className="rounded-md bg-white/15 px-2 py-1 text-[10px] font-bold">
                  {config.hd.liveButtonText}
                </span>
              </div>
            </div>
          </div>

          {/* Right WAY Half */}
          <div
            onClick={() => setEditingSide('way')}
            style={{
              clipPath: 'polygon(56% 0, 100% 0, 100% 100%, 44% 100%)',
              backgroundImage: wayGrad,
            }}
            className={`absolute inset-0 z-10 cursor-pointer transition ${
              editingSide === 'way' ? 'ring-inset ring-4 ring-teal-400/70' : 'opacity-90 hover:opacity-100'
            }`}
          >
            {config.way.backgroundImageUrl && (
              <>
                <img
                  src={config.way.backgroundImageUrl}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <div
                  className="absolute inset-0"
                  style={{
                    backgroundImage: wayGrad,
                    opacity: (config.way.backgroundOverlayOpacity ?? 78) / 100,
                  }}
                />
              </>
            )}
            {config.way.watermarkLogoUrl && (
              <img
                src={config.way.watermarkLogoUrl}
                alt=""
                className="pointer-events-none absolute right-6 top-4 h-52 w-auto"
                style={{ opacity: (config.way.watermarkOpacity ?? 9) / 100 }}
              />
            )}
            <div className="relative z-10 ml-auto flex h-full flex-col items-end justify-center px-6 text-right max-w-[52%]">
              <span className="text-[9px] font-bold text-teal-300 uppercase">{config.way.eyebrow}</span>
              {config.way.logoUrl && (
                <img src={config.way.logoUrl} alt="" className="mt-1 h-8 w-auto object-contain" />
              )}
              <span className="text-lg font-extrabold mt-0.5">
                {config.way.titleMain} <span className="text-teal-300">{config.way.titleAccent}</span>
              </span>
              <p className="mt-1 text-[11px] italic text-amber-200/90 line-clamp-1">{config.way.tagline}</p>
              <div className="mt-3 flex gap-1.5">
                <span className="rounded-md bg-teal-500/20 px-2 py-1 text-[10px] font-bold text-teal-100">
                  {config.way.liveButtonText}
                </span>
                <span className="rounded-md bg-teal-400 px-2.5 py-1 text-[10px] font-extrabold text-slate-950">
                  {config.way.enterButtonText}
                </span>
              </div>
            </div>
          </div>

          {/* Center Crest Preview */}
          {config.centerLogoUrl && (
            <div className="pointer-events-none absolute left-1/2 top-1/2 z-30 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-amber-400/70 bg-[#071824]/90 shadow-xl">
              <img src={config.centerLogoUrl} alt="" className="h-7 w-auto object-contain" />
            </div>
          )}
        </div>
      </div>

      {/* GENERAL PORTAL BAR & CENTER LOGO */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-4 text-sm font-extrabold text-slate-900">
          Genel Giriş Ekranı Üst Şerit &amp; Orta Arma
        </h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 items-end">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Sol Üst Portal Başlığı
            </label>
            <input
              value={config.portalBadgeText}
              onChange={(e) => setConfig({ ...config, portalBadgeText: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Orta Daire Arma Logosu
            </label>
            <div className="flex gap-2">
              <input
                value={config.centerLogoUrl}
                onChange={(e) => setConfig({ ...config, centerLogoUrl: e.target.value })}
                placeholder="/assets/brand/logo.png"
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800">
                <Upload className="h-3.5 w-3.5" />
                <span>{uploadingField === 'centerLogoUrl' ? '...' : 'Yükle'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUpload('centerLogoUrl', f);
                  }}
                />
              </label>
            </div>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">
            <span>Güvenlik politikası gereği yönetim paneli linki herkese açık sayfalarda gizlidir (/x/admin).</span>
          </div>
        </div>
      </div>

      {/* SIDE SELECTOR (LEFT HD vs RIGHT WAY) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setEditingSide('hd')}
              className={`rounded-lg px-4 py-2 text-xs font-extrabold transition ${
                editingSide === 'hd'
                  ? 'bg-[#0F9EA8] text-white shadow'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sol Panel • SEMERKAND HD
            </button>
            <button
              type="button"
              onClick={() => setEditingSide('way')}
              className={`rounded-lg px-4 py-2 text-xs font-extrabold transition ${
                editingSide === 'way'
                  ? 'bg-[#0E3147] text-white shadow'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sağ Panel • SEMERKAND WAY
            </button>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-[11px] font-extrabold ${
              isWaySide ? 'bg-teal-100 text-teal-900' : 'bg-amber-100 text-amber-900'
            }`}
          >
            {isWaySide ? 'SEMERKAND WAY tarafı düzenleniyor' : 'SEMERKAND HD tarafı düzenleniyor'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* COLUMN A: TEXTS, BADGES, BUTTONS, TAGS */}
          <div className="space-y-4">
            <h4 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <Type className="h-4 w-4 text-[#0F9EA8]" /> Yazılar, Rozetler ve Butonlar
            </h4>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Üst Rozet</label>
                <input
                  value={side.topBadge}
                  onChange={(e) => updateSide({ topBadge: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Üst Küçük Başlık</label>
                <input
                  value={side.eyebrow}
                  onChange={(e) => updateSide({ eyebrow: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Ana Başlık</label>
                <input
                  value={side.titleMain}
                  onChange={(e) => updateSide({ titleMain: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Vurgulu Başlık (Renkli)</label>
                <input
                  value={side.titleAccent}
                  onChange={(e) => updateSide({ titleAccent: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">Slogan (İtalik)</label>
              <input
                value={side.tagline}
                onChange={(e) => updateSide({ tagline: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">Açıklama Metni</label>
              <textarea
                rows={3}
                value={side.description}
                onChange={(e) => updateSide({ description: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Giriş Butonu Metni</label>
                <input
                  value={side.enterButtonText}
                  onChange={(e) => updateSide({ enterButtonText: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Canlı Butonu Metni</label>
                <input
                  value={side.liveButtonText}
                  onChange={(e) => updateSide({ liveButtonText: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                />
              </div>
            </div>

            {/* Editable Tags / Chips */}
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-600">
                Alt Bilgi Etiketleri (Frekans / Dil Rozetleri)
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {(side.tags || []).map((t, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700"
                  >
                    {t}
                    <button
                      type="button"
                      onClick={() => removeTag(idx)}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addTag();
                    }
                  }}
                  placeholder="Yeni etiket ekle (örn: Türksat 5B veya English)"
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={addTag}
                  className="inline-flex items-center gap-1 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950"
                >
                  <Plus className="h-3.5 w-3.5" /> Ekle
                </button>
              </div>
            </div>
          </div>

          {/* COLUMN B: LOGOS, WATERMARKS, BACKGROUND IMAGE & COLORS */}
          <div className="space-y-4">
            <h4 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <ImageIcon className="h-4 w-4 text-[#0F9EA8]" /> Görseller, Logolar ve Arka Plan
            </h4>

            {/* Main Card Logo */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
              <label className="block text-xs font-extrabold text-slate-700">
                Kanal Ana Logosu (PNG / Animasyonlu WebP / WebM)
              </label>
              <div className="flex items-center gap-2">
                <input
                  value={side.logoUrl}
                  onChange={(e) => updateSide({ logoUrl: e.target.value })}
                  placeholder="/assets/brand/semerkand-hd-animated.webp"
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{uploadingField === 'logoUrl' ? '...' : 'Yükle'}</span>
                  <input
                    type="file"
                    accept="image/*,video/webm,video/mp4,.webp,.mov"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUpload('logoUrl', f);
                    }}
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: 'Animasyonlu 3D HD', url: '/assets/brand/semerkand-hd-animated.webp' },
                  { label: 'Animasyonlu 3D Way', url: '/assets/brand/semerkand-way-animated.webp' },
                  { label: 'Statik HD', url: '/assets/brand/logo.png' },
                  { label: 'Statik Way Yatay', url: '/assets/brand/semerkandway.png' },
                ].map((lp) => (
                  <button
                    key={lp.url}
                    type="button"
                    onClick={() => updateSide({ logoUrl: lp.url })}
                    className="rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 hover:border-[#0F9EA8] hover:text-[#0F9EA8]"
                  >
                    {lp.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Animated Background Watermark Logo */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold text-slate-700">
                  Arka Plan Hareketli Filigran Logosu
                </label>
                <span className="text-[11px] font-bold text-slate-500">
                  Opaklık: %{side.watermarkOpacity ?? 10}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  value={side.watermarkLogoUrl}
                  onChange={(e) => updateSide({ watermarkLogoUrl: e.target.value })}
                  placeholder="/assets/brand/logo.png"
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{uploadingField === 'watermarkLogoUrl' ? '...' : 'Yükle'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUpload('watermarkLogoUrl', f);
                    }}
                  />
                </label>
              </div>
              <input
                type="range"
                min={0}
                max={45}
                value={side.watermarkOpacity ?? 10}
                onChange={(e) => updateSide({ watermarkOpacity: Number(e.target.value) })}
                className="w-full accent-[#0F9EA8]"
              />
            </div>

            {/* Full-bleed Background Image */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold text-slate-700">
                  Arka Plan Görseli (Fotoğraf / Banner)
                </label>
                {side.backgroundImageUrl && (
                  <button
                    type="button"
                    onClick={() => updateSide({ backgroundImageUrl: '' })}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:underline"
                  >
                    <Trash2 className="h-3 w-3" /> Görseli Kaldır
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <input
                  value={side.backgroundImageUrl}
                  onChange={(e) => updateSide({ backgroundImageUrl: e.target.value })}
                  placeholder="Boş bırakılırsa gradyan renk kullanılır veya görsel yükleyin..."
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{uploadingField === 'backgroundImageUrl' ? '...' : 'Yükle'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUpload('backgroundImageUrl', f);
                    }}
                  />
                </label>
              </div>
              {/* Quick Pick from Built-in Studio Backgrounds */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: 'Semerkand Registan', url: '/assets/sliders/semerkand-registan.jpg' },
                  { label: 'Aziz İstanbul', url: '/assets/sliders/aziz-istanbul.png' },
                  { label: 'Ulu Cami', url: '/assets/programs/ulu-cami.png' },
                  { label: 'Hasbihal', url: '/assets/programs/hasbihal.png' },
                ].map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => updateSide({ backgroundImageUrl: preset.url })}
                    className="rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 hover:border-[#0F9EA8] hover:text-[#0F9EA8]"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div>
                <div className="flex justify-between text-[11px] font-semibold text-slate-500">
                  <span>Arka Plan Karartma / Renk Perdesi</span>
                  <span>%{side.backgroundOverlayOpacity ?? 75}</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={95}
                  value={side.backgroundOverlayOpacity ?? 75}
                  onChange={(e) => updateSide({ backgroundOverlayOpacity: Number(e.target.value) })}
                  className="w-full accent-amber-500"
                />
              </div>
            </div>

            {/* Gradient Colors */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <h5 className="mb-2.5 flex items-center gap-1.5 text-xs font-extrabold text-slate-700">
                <Palette className="h-3.5 w-3.5 text-amber-500" /> Arka Plan Gradyan Renkleri
              </h5>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex items-center gap-2 text-xs font-semibold">
                  <input
                    type="color"
                    value={side.gradientFrom}
                    onChange={(e) => updateSide({ gradientFrom: e.target.value })}
                    className="h-9 w-12 rounded-lg border border-slate-300 bg-white p-0.5"
                  />
                  <span>Başlangıç ({side.gradientFrom})</span>
                </label>
                <label className="flex items-center gap-2 text-xs font-semibold">
                  <input
                    type="color"
                    value={side.gradientTo}
                    onChange={(e) => updateSide({ gradientTo: e.target.value })}
                    className="h-9 w-12 rounded-lg border border-slate-300 bg-white p-0.5"
                  />
                  <span>Bitiş ({side.gradientTo})</span>
                </label>
              </div>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
};
