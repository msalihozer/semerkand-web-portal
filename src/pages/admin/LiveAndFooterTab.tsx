import React, { useEffect, useState } from 'react';
import {
  Radio,
  Save,
  Plus,
  Trash2,
  FileText,
  Mail,
  CheckCheck,
  Edit3,
  X,
  Upload,
  LayoutPanelTop,
  Server,
  RefreshCw,
  Activity,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Youtube,
  Reply,
  MessageSquareOff,
  User,
} from 'lucide-react';
import { ChannelConfig, ChannelId, CorporatePage, InboxMessage } from '../../types';
import { apiFetch } from '../../utils/api';
import { SmartMediaPlayer } from '../../components/SmartMediaPlayer';

async function uploadMediaFile(file: File): Promise<string> {
  const fd = new FormData();
  fd.append('file', file);
  const res = await apiFetch<{ url: string }>('/api/admin/upload', { method: 'POST', body: fd }, true);
  return res.url;
}

interface RelayStats {
  channelId: string;
  activeSourceRole: 'primary' | 'backup' | 'offline';
  activeSourceUrl: string | null;
  activeViewers: number;
  cachedSegments: number;
  cacheSizeBytes: number;
  upstreamRequests: number;
  upstreamBytes: number;
  clientRequests: number;
  clientBytes: number;
  bandwidthSavedBytes: number;
  offloadFactor: number;
  cacheHits: number;
  cacheMisses: number;
  coalescedHits: number;
  cacheHitRatioPct: number;
  failovers: number;
  lastSuccessAt: string | null;
  lastError: string | null;
  lastErrorAt: string | null;
}

interface ProbeCheck {
  role: 'primary' | 'backup';
  url: string;
  ok: boolean;
  status: number;
  latencyMs: number;
  detail: string;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

// ===================================================
// 1. LIVE STREAM & CHANNEL SETTINGS
// ===================================================
export const LiveSettingsManager: React.FC<{
  channel: ChannelConfig;
  onRefresh: () => void;
  onNotify: (m: string) => void;
}> = ({ channel, onRefresh, onNotify }) => {
  const [form, setForm] = useState(channel);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [relayStats, setRelayStats] = useState<RelayStats | null>(null);
  const [probeChecks, setProbeChecks] = useState<ProbeCheck[] | null>(null);
  const [probing, setProbing] = useState(false);
  const [flushing, setFlushing] = useState(false);

  useEffect(() => {
    setForm(channel);
    setSaveError(null);
    setProbeChecks(null);
  }, [channel]);

  useEffect(() => {
    let active = true;
    const loadStats = () => {
      apiFetch<RelayStats>(`/api/admin/live-relay/${channel.id}/stats`, {}, true)
        .then((s) => {
          if (active) setRelayStats(s);
        })
        .catch(() => {});
    };
    loadStats();
    const timer = window.setInterval(loadStats, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [channel.id]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    try {
      const updated = await apiFetch<ChannelConfig>(
        `/api/admin/channels/${channel.id}`,
        { method: 'PUT', body: JSON.stringify(form) },
        true
      );
      setForm(updated);
      onNotify(`${channel.name} canlı yayın adresleri ve CDN ayarları kaydedildi.`);
      onRefresh();
    } catch (err: any) {
      setSaveError(err.message || 'Ayarlar kaydedilirken hata oluştu.');
    } finally {
      setSaving(false);
    }
  };

  const handleProbe = async () => {
    setProbing(true);
    setSaveError(null);
    try {
      const res = await apiFetch<{ checks: ProbeCheck[]; stats: RelayStats }>(
        `/api/admin/live-relay/${channel.id}/probe`,
        { method: 'POST' },
        true
      );
      setProbeChecks(res.checks);
      setRelayStats(res.stats);
      onNotify('Kiloview E3 yayın kaynakları test edildi.');
    } catch (err: any) {
      setSaveError(err.message || 'Kaynak testi başarısız oldu.');
    } finally {
      setProbing(false);
    }
  };

  const handleFlush = async () => {
    setFlushing(true);
    setSaveError(null);
    try {
      const res = await apiFetch<{ ok: boolean; stats: RelayStats }>(
        `/api/admin/live-relay/${channel.id}/flush`,
        { method: 'POST' },
        true
      );
      setRelayStats(res.stats);
      onNotify(`${channel.name} RAM önbelleği temizlendi.`);
    } catch (err: any) {
      setSaveError(err.message || 'Önbellek temizlenemedi.');
    } finally {
      setFlushing(false);
    }
  };

  const sourceType: 'cdn' | 'youtube' = form.liveSourceType === 'cdn' ? 'cdn' : 'youtube';
  const useRelay = form.useRelay !== false;
  const isHlsSource =
    /\.m3u8(\?.*)?$/i.test(form.liveStreamUrl || '') ||
    /\.m3u8(\?.*)?$/i.test(form.liveBackupUrl || '');
  const previewUrl =
    sourceType === 'youtube'
      ? form.liveYoutubeUrl || ''
      : useRelay && isHlsSource
        ? `/api/live/${channel.id}/playlist.m3u8`
        : form.liveStreamUrl;

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {saveError && (
        <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <Radio className="h-5 w-5 text-red-600" />
              Canlı Yayın Adresleri &amp; Kanal Bilgileri
            </h2>
            <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={form.isLiveActive}
                onChange={(e) => setForm({ ...form, isLiveActive: e.target.checked })}
              />
              <span className="text-emerald-700">Canlı Yayın Aktif</span>
            </label>
          </div>

          {/* LIVE SOURCE MODE SELECTOR: YOUTUBE vs CDN */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                Canlı Yayın Kaynağı Seçimi
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                  sourceType === 'youtube'
                    ? 'bg-red-100 text-red-700'
                    : 'bg-teal-100 text-teal-800'
                }`}
              >
                {sourceType === 'youtube' ? 'Aktif: YouTube' : 'Aktif: CDN (HLS)'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setForm({ ...form, liveSourceType: 'youtube' })}
                className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-xs font-extrabold transition ${
                  sourceType === 'youtube'
                    ? 'border-red-500 bg-red-600 text-white shadow-md'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-red-300 hover:text-red-600'
                }`}
              >
                <Youtube className="h-4 w-4 shrink-0" />
                <span>YouTube Canlı Yayın</span>
              </button>

              <button
                type="button"
                onClick={() => setForm({ ...form, liveSourceType: 'cdn' })}
                className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-xs font-extrabold transition ${
                  sourceType === 'cdn'
                    ? 'border-[#0F9EA8] bg-[#0F9EA8] text-white shadow-md'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-[#0F9EA8] hover:text-[#0F9EA8]'
                }`}
              >
                <Server className="h-4 w-4 shrink-0" />
                <span>CDN / Kiloview (HLS)</span>
              </button>
            </div>
          </div>

          {sourceType === 'youtube' ? (
            <div className="space-y-3 rounded-xl border border-red-200/80 bg-red-50/40 p-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-800">
                  YouTube Canlı Yayın Adresi *
                </label>
                <input
                  required
                  value={form.liveYoutubeUrl || ''}
                  onChange={(e) => setForm({ ...form, liveYoutubeUrl: e.target.value })}
                  placeholder="https://www.youtube.com/watch?v=... veya https://www.youtube.com/live/..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono outline-none focus:border-red-500"
                />
                <p className="mt-1.5 text-[11px] text-slate-600 leading-relaxed">
                  Desteklenen biçimler: <code>youtube.com/watch?v=...</code>, <code>youtube.com/live/...</code>,{' '}
                  <code>youtu.be/...</code> veya kanalın 7/24 canlı yayını için{' '}
                  <code>https://www.youtube.com/embed/live_stream?channel=UC...</code>
                </p>
              </div>
              <div className="flex items-center gap-2 rounded-lg bg-white/80 px-3 py-2 text-[11px] text-slate-600 border border-slate-200">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#0F9EA8]" />
                <span>
                  Kiloview E3 / CDN adresleriniz silinmeden saklanır; istediğiniz zaman tek tıkla <strong>CDN / Kiloview (HLS)</strong> moduna dönebilirsiniz.
                </span>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5 rounded-xl border border-teal-200/80 bg-teal-50/30 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-800">
                  CDN / Kiloview E3 Kaynak Adresleri
                </span>
                <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useRelay}
                    onChange={(e) => setForm({ ...form, useRelay: e.target.checked })}
                  />
                  <span className="text-[#0F9EA8]">CDN / Origin-Shield Aktif</span>
                </label>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Birincil Kaynak Akış Adresi (Kiloview E3 Lokal/Dış HLS .m3u8) *
                </label>
                <input
                  required
                  value={form.liveStreamUrl}
                  onChange={(e) => setForm({ ...form, liveStreamUrl: e.target.value })}
                  placeholder="http://172.30.6.241/hls/HD/playlist.m3u8"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Yedek Kaynak Akış Adresi (Otomatik Failover — İsteğe Bağlı)
                </label>
                <input
                  value={form.liveBackupUrl || ''}
                  onChange={(e) => setForm({ ...form, liveBackupUrl: e.target.value })}
                  placeholder="http://176.236.251.241/hls/HD/playlist.m3u8"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Birincil kaynak kesilir, zaman aşımına uğrar veya boş veri dönerse sistem otomatik olarak yedek adrese geçer.
                </p>
              </div>

              {useRelay && isHlsSource && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>
                    İzleyicilere yalnızca maskeli yayın yolu sunulur:{' '}
                    <code className="rounded bg-white px-1.5 py-0.5 font-mono font-bold text-slate-900">
                      /api/live/{channel.id}/playlist.m3u8
                    </code>
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Canlı Yayın Başlığı</label>
              <input
                value={form.liveTitle}
                onChange={(e) => setForm({ ...form, liveTitle: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Alt Bilgi / Frekans Şeridi</label>
              <input
                value={form.liveSubtitle}
                onChange={(e) => setForm({ ...form, liveSubtitle: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Kanal Sloganı</label>
              <input
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Logo Görseli</label>
              <div className="flex gap-2">
                <input
                  value={form.logo}
                  onChange={(e) => setForm({ ...form, logo: e.target.value })}
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white">
                  <Upload className="h-3.5 w-3.5" />
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const url = await uploadMediaFile(f);
                      setForm((prev) => ({ ...prev, logo: url }));
                    }}
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              İletişim Bilgileri
            </h3>
            <input
              value={form.contact.address}
              onChange={(e) =>
                setForm({ ...form, contact: { ...form.contact, address: e.target.value } })
              }
              placeholder="Adres"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                value={form.contact.phone}
                onChange={(e) =>
                  setForm({ ...form, contact: { ...form.contact, phone: e.target.value } })
                }
                placeholder="Telefon"
                className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
              <input
                value={form.contact.email}
                onChange={(e) =>
                  setForm({ ...form, contact: { ...form.contact, email: e.target.value } })
                }
                placeholder="E-posta"
                className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
              <input
                value={form.contact.kep || ''}
                onChange={(e) =>
                  setForm({ ...form, contact: { ...form.contact, kep: e.target.value } })
                }
                placeholder="KEP Adresi"
                className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0F9EA8] px-6 py-2.5 text-xs font-extrabold text-white shadow hover:bg-[#0B858E] disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Kaydediliyor...' : 'Ayarları Kaydet'}</span>
            </button>
          </div>
        </div>

        {/* Live Stream Preview */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900">Canlı Yayın Önizlemesi</h3>
          <p className="text-xs text-slate-500">
            Sol sürükle: Işık • Sağ sürükle: Ses • Çift tık: ±10 sn
          </p>
          <SmartMediaPlayer
            media={{
              id: `admin-preview-${channel.id}`,
              channelId: channel.id,
              title: form.liveTitle,
              subtitle: form.liveSubtitle,
              url: previewUrl,
              poster: form.livePoster,
              isLive: true,
            }}
            compact
          />
        </div>
      </div>

      {/* SELF-HOSTED CDN / ORIGIN-SHIELD MONITOR */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#0F9EA8] to-teal-600 text-white shadow">
              <Server className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <span>Yerleşik HLS CDN / Origin-Shield Katmanı</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                    sourceType === 'youtube'
                      ? 'bg-red-100 text-red-700'
                      : relayStats?.activeSourceRole === 'primary'
                        ? 'bg-emerald-100 text-emerald-700'
                        : relayStats?.activeSourceRole === 'backup'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {sourceType === 'youtube'
                    ? 'YouTube Modu Aktif (CDN Beklemede)'
                    : relayStats?.activeSourceRole === 'primary'
                      ? 'Birincil Aktif'
                      : relayStats?.activeSourceRole === 'backup'
                        ? 'Yedek Devrede'
                        : 'Hazır / Beklemede'}
                </span>
              </h2>
              <p className="text-xs text-slate-500">
                Kiloview E3 cihazından segmentleri yalnızca <strong>1 kez</strong> çekip RAM önbelleğinden binlerce izleyiciye dağıtır; cihaz IP&apos;sini gizler.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleProbe}
              disabled={probing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <Activity className="h-3.5 w-3.5 text-[#0F9EA8]" />
              <span>{probing ? 'Test Ediliyor...' : 'Kaynakları Test Et'}</span>
            </button>
            <button
              type="button"
              onClick={handleFlush}
              disabled={flushing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${flushing ? 'animate-spin' : ''}`} />
              <span>Önbelleği Temizle</span>
            </button>
          </div>
        </div>

        {/* Live Relay Metrics Grid */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">Önbellek İsabeti</p>
            <p className="mt-1 text-lg font-extrabold text-emerald-600">
              %{relayStats?.cacheHitRatioPct ?? 0}
            </p>
            <p className="text-[10px] text-slate-500">
              {relayStats?.cacheHits ?? 0} hit / {relayStats?.cacheMisses ?? 0} pull
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">Kiloview&apos;dan Çekilen</p>
            <p className="mt-1 text-lg font-extrabold text-slate-900">
              {formatBytes(relayStats?.upstreamBytes ?? 0)}
            </p>
            <p className="text-[10px] text-slate-500">
              {relayStats?.upstreamRequests ?? 0} istek
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">İzleyicilere Dağıtılan</p>
            <p className="mt-1 text-lg font-extrabold text-[#0F9EA8]">
              {formatBytes(relayStats?.clientBytes ?? 0)}
            </p>
            <p className="text-[10px] text-slate-500">
              {relayStats?.offloadFactor ? `${relayStats.offloadFactor}x çarpan` : '0 istek'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">RAM Önbellek</p>
            <p className="mt-1 text-lg font-extrabold text-slate-900">
              {formatBytes(relayStats?.cacheSizeBytes ?? 0)}
            </p>
            <p className="text-[10px] text-slate-500">
              {relayStats?.cachedSegments ?? 0} segment hazır
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">Aktif İzleyici (~)</p>
            <p className="mt-1 text-lg font-extrabold text-amber-600">
              {relayStats?.activeViewers ?? 0}
            </p>
            <p className="text-[10px] text-slate-500">
              Failover: {relayStats?.failovers ?? 0}
            </p>
          </div>
        </div>

        {/* Probe Diagnostics */}
        {probeChecks && (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {probeChecks.map((chk) => (
              <div
                key={chk.role}
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs ${
                  chk.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-rose-200 bg-rose-50 text-rose-900'
                }`}
              >
                {chk.ok ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                )}
                <div className="min-w-0">
                  <p className="font-extrabold">
                    {chk.role === 'primary' ? 'Birincil Kaynak' : 'Yedek Kaynak'} ({chk.latencyMs} ms)
                  </p>
                  <p className="truncate font-mono text-[11px] opacity-80">{chk.url}</p>
                  <p className="mt-0.5 font-semibold">{chk.detail}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </form>
  );
};

// ===================================================
// 2. DYNAMIC FOOTER & SITEMAP BUILDER
// ===================================================
export const FooterBuilderManager: React.FC<{
  channel: ChannelConfig;
  pages: CorporatePage[];
  onRefresh: () => void;
  onNotify: (m: string) => void;
}> = ({ channel, pages, onRefresh, onNotify }) => {
  const [footer, setFooter] = useState(channel.footer);
  const [saving, setSaving] = useState(false);
  const [editingPage, setEditingPage] = useState<Partial<CorporatePage> | null>(null);

  useEffect(() => {
    setFooter(channel.footer);
  }, [channel]);

  const saveFooter = async () => {
    setSaving(true);
    try {
      await apiFetch(
        `/api/admin/channels/${channel.id}`,
        { method: 'PUT', body: JSON.stringify({ footer }) },
        true
      );
      onNotify(`${channel.name} dinamik footer ayarları kaydedildi.`);
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const savePage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPage) return;
    if (editingPage.id) {
      await apiFetch(
        `/api/admin/${channel.id}/pages/${editingPage.id}`,
        { method: 'PUT', body: JSON.stringify(editingPage) },
        true
      );
      onNotify('Kurumsal sayfa güncellendi.');
    } else {
      await apiFetch(
        `/api/admin/${channel.id}/pages`,
        { method: 'POST', body: JSON.stringify(editingPage) },
        true
      );
      onNotify('Yeni kurumsal sayfa oluşturuldu.');
    }
    setEditingPage(null);
    onRefresh();
  };

  const deletePage = async (id: string) => {
    if (!window.confirm('Bu sayfayı silmek istediğinize emin misiniz?')) return;
    await apiFetch(`/api/admin/${channel.id}/pages/${id}`, { method: 'DELETE' }, true);
    onNotify('Sayfa silindi.');
    onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <LayoutPanelTop className="h-6 w-6 text-[#0F9EA8]" />
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              Dinamik Sayfa Alt Alanı (Footer) &amp; Site Haritası
            </h2>
            <p className="text-xs text-slate-500">
              Hakkında linkleri, Frekans kartları, Yayın Grubu logoları ve Sosyal Medya adreslerini ekleyin/çıkarın.
            </p>
          </div>
        </div>
        <button
          onClick={saveFooter}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0F9EA8] px-5 py-2.5 text-xs font-extrabold text-white shadow"
        >
          <Save className="h-4 w-4" />
          <span>{saving ? 'Kaydediliyor...' : 'Footer Değişikliklerini Kaydet'}</span>
        </button>
      </div>

      {/* COPYRIGHT */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <label className="mb-1.5 block text-xs font-extrabold text-slate-700">Telif Hakkı Metni</label>
        <input
          value={footer.copyrightText}
          onChange={(e) => setFooter({ ...footer, copyrightText: e.target.value })}
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* ABOUT / SITEMAP LINKS */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900">HAKKINDA / Site Haritası Linkleri</h3>
            <button
              type="button"
              onClick={() =>
                setFooter({
                  ...footer,
                  aboutLinks: [
                    ...footer.aboutLinks,
                    { id: `fl-${Date.now()}`, label: 'Yeni Bağlantı', url: `/${channel.id}/sayfa/kunye`, isExternal: false },
                  ],
                })
              }
              className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-extrabold text-slate-950"
            >
              <Plus className="h-3.5 w-3.5" /> Link Ekle
            </button>
          </div>
          <div className="space-y-2">
            {footer.aboutLinks.map((lnk, idx) => (
              <div key={lnk.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-2.5">
                <input
                  value={lnk.label}
                  onChange={(e) => {
                    const next = [...footer.aboutLinks];
                    next[idx] = { ...lnk, label: e.target.value };
                    setFooter({ ...footer, aboutLinks: next });
                  }}
                  placeholder="Başlık"
                  className="w-36 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                />
                <input
                  value={lnk.url}
                  onChange={(e) => {
                    const next = [...footer.aboutLinks];
                    next[idx] = { ...lnk, url: e.target.value };
                    setFooter({ ...footer, aboutLinks: next });
                  }}
                  placeholder="URL (/hd/sayfa/... veya https://...)"
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    setFooter({
                      ...footer,
                      aboutLinks: footer.aboutLinks.filter((x) => x.id !== lnk.id),
                    })
                  }
                  className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* FREQUENCIES / PLATFORMS */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900">Frekans &amp; Platform Kartları</h3>
            <button
              type="button"
              onClick={() =>
                setFooter({
                  ...footer,
                  frequencies: [
                    ...footer.frequencies,
                    { id: `fr-${Date.now()}`, platform: 'D-SMART', channelNo: '00. KANAL', details: 'Detay bilgisi', image: '', active: true },
                  ],
                })
              }
              className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-extrabold text-slate-950"
            >
              <Plus className="h-3.5 w-3.5" /> Platform Ekle
            </button>
          </div>
          <div className="space-y-2.5">
            {footer.frequencies.map((fr, idx) => (
              <div key={fr.id} className="rounded-xl bg-slate-50 p-3 space-y-2">
                <div className="flex gap-2">
                  <input
                    value={fr.platform}
                    onChange={(e) => {
                      const next = [...footer.frequencies];
                      next[idx] = { ...fr, platform: e.target.value };
                      setFooter({ ...footer, frequencies: next });
                    }}
                    placeholder="Platform"
                    className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold"
                  />
                  <input
                    value={fr.channelNo}
                    onChange={(e) => {
                      const next = [...footer.frequencies];
                      next[idx] = { ...fr, channelNo: e.target.value };
                      setFooter({ ...footer, frequencies: next });
                    }}
                    placeholder="Kanal No"
                    className="w-32 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                  />
                  <input
                    value={fr.image}
                    onChange={(e) => {
                      const next = [...footer.frequencies];
                      next[idx] = { ...fr, image: e.target.value };
                      setFooter({ ...footer, frequencies: next });
                    }}
                    placeholder="Görsel URL (boş ise metin kart)"
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setFooter({
                        ...footer,
                        frequencies: footer.frequencies.filter((x) => x.id !== fr.id),
                      })
                    }
                    className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <input
                  value={fr.details}
                  onChange={(e) => {
                    const next = [...footer.frequencies];
                    next[idx] = { ...fr, details: e.target.value };
                    setFooter({ ...footer, frequencies: next });
                  }}
                  placeholder="Frekans detayları"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                />
              </div>
            ))}
          </div>
        </div>

        {/* SISTER BRANDS */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900">Yayın Grubu / Kardeş Kuruluşlar</h3>
            <button
              type="button"
              onClick={() =>
                setFooter({
                  ...footer,
                  sisterBrands: [
                    ...footer.sisterBrands,
                    { id: `sb-${Date.now()}`, name: 'Yeni Kuruluş', url: 'https://semerkand.com', logo: '' },
                  ],
                })
              }
              className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-extrabold text-slate-950"
            >
              <Plus className="h-3.5 w-3.5" /> Kuruluş Ekle
            </button>
          </div>
          <div className="space-y-2">
            {footer.sisterBrands.map((sb, idx) => (
              <div key={sb.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-2.5">
                <input
                  value={sb.name}
                  onChange={(e) => {
                    const next = [...footer.sisterBrands];
                    next[idx] = { ...sb, name: e.target.value };
                    setFooter({ ...footer, sisterBrands: next });
                  }}
                  placeholder="Ad"
                  className="w-32 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold"
                />
                <input
                  value={sb.url}
                  onChange={(e) => {
                    const next = [...footer.sisterBrands];
                    next[idx] = { ...sb, url: e.target.value };
                    setFooter({ ...footer, sisterBrands: next });
                  }}
                  placeholder="Web URL"
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                />
                <input
                  value={sb.logo}
                  onChange={(e) => {
                    const next = [...footer.sisterBrands];
                    next[idx] = { ...sb, logo: e.target.value };
                    setFooter({ ...footer, sisterBrands: next });
                  }}
                  placeholder="Logo URL"
                  className="w-36 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    setFooter({
                      ...footer,
                      sisterBrands: footer.sisterBrands.filter((x) => x.id !== sb.id),
                    })
                  }
                  className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* SOCIAL LINKS */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900">Sosyal Medya Adresleri</h3>
            <button
              type="button"
              onClick={() =>
                setFooter({
                  ...footer,
                  socialLinks: [
                    ...footer.socialLinks,
                    { id: `soc-${Date.now()}`, platform: 'instagram', label: 'Instagram', url: 'https://instagram.com/' },
                  ],
                })
              }
              className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-extrabold text-slate-950"
            >
              <Plus className="h-3.5 w-3.5" /> Hesap Ekle
            </button>
          </div>
          <div className="space-y-2">
            {footer.socialLinks.map((soc, idx) => (
              <div key={soc.id} className="flex items-center gap-2 rounded-xl bg-slate-50 p-2.5">
                <select
                  value={soc.platform}
                  onChange={(e) => {
                    const next = [...footer.socialLinks];
                    next[idx] = { ...soc, platform: e.target.value, label: e.target.value };
                    setFooter({ ...footer, socialLinks: next });
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold"
                >
                  <option value="facebook">Facebook</option>
                  <option value="twitter">X / Twitter</option>
                  <option value="youtube">YouTube</option>
                  <option value="instagram">Instagram</option>
                  <option value="web">Web</option>
                </select>
                <input
                  value={soc.url}
                  onChange={(e) => {
                    const next = [...footer.socialLinks];
                    next[idx] = { ...soc, url: e.target.value };
                    setFooter({ ...footer, socialLinks: next });
                  }}
                  placeholder="https://..."
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    setFooter({
                      ...footer,
                      socialLinks: footer.socialLinks.filter((x) => x.id !== soc.id),
                    })
                  }
                  className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* CORPORATE PAGES CMS */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <FileText className="h-5 w-5 text-[#0F9EA8]" />
            Kurumsal Sayfalar (Künye, Hukuki Şartlar, Reklam vb.)
          </h3>
          <button
            type="button"
            onClick={() => setEditingPage({ title: '', slug: '', content: '<p></p>' })}
            className="inline-flex items-center gap-1 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950"
          >
            <Plus className="h-4 w-4" /> Yeni Sayfa Ekle
          </button>
        </div>

        {editingPage && (
          <form onSubmit={savePage} className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-3">
            <div className="flex justify-between items-center">
              <h4 className="text-xs font-extrabold">
                {editingPage.id ? 'Sayfayı Düzenle' : 'Yeni Kurumsal Sayfa'}
              </h4>
              <button type="button" onClick={() => setEditingPage(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                required
                value={editingPage.title || ''}
                onChange={(e) => setEditingPage({ ...editingPage, title: e.target.value })}
                placeholder="Sayfa Başlığı *"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
              />
              <input
                value={editingPage.slug || ''}
                onChange={(e) => setEditingPage({ ...editingPage, slug: e.target.value })}
                placeholder="Slug (örn: kunye, reklam)"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
            <textarea
              rows={6}
              value={editingPage.content || ''}
              onChange={(e) => setEditingPage({ ...editingPage, content: e.target.value })}
              placeholder="HTML veya metin içerik..."
              className="w-full rounded-lg border border-slate-300 bg-white p-3 text-xs font-mono"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white"
              >
                Sayfayı Kaydet
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {pages.map((p) => (
            <div key={p.id} className="flex items-center justify-between p-3.5 text-xs">
              <div>
                <p className="font-bold text-slate-900">{p.title}</p>
                <p className="text-slate-500">/{channel.id}/sayfa/{p.slug}</p>
              </div>
              <div className="flex gap-1">
                <button
                  onClick={() => setEditingPage(p)}
                  className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
                >
                  <Edit3 className="h-4 w-4" />
                </button>
                <button
                  onClick={() => deletePage(p.id)}
                  className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// ===================================================
// 3. INBOX MESSAGES MANAGER
// ===================================================
export const InboxManager: React.FC<{
  channelId: ChannelId;
  messages: InboxMessage[];
  onRefresh: () => void;
  onNotify: (m: string) => void;
}> = ({ channelId, messages, onRefresh, onNotify }) => {
  const [filter, setFilter] = useState<'all' | 'wants_reply' | 'audience' | 'contact' | 'unread'>('all');

  const toggleRead = async (msg: InboxMessage) => {
    await apiFetch(
      `/api/admin/${channelId}/messages/${msg.id}/read`,
      { method: 'PATCH', body: JSON.stringify({ isRead: !msg.isRead }) },
      true
    );
    onRefresh();
  };

  const remove = async (id: string) => {
    if (!window.confirm('Bu mesajı silmek istediğinize emin misiniz?')) return;
    await apiFetch(`/api/admin/${channelId}/messages/${id}`, { method: 'DELETE' }, true);
    onNotify('Mesaj silindi.');
    onRefresh();
  };

  const wantsReplyCount = messages.filter((m) => m.wantsResponse).length;
  const unreadCount = messages.filter((m) => !m.isRead).length;

  const filtered = messages.filter((m) => {
    if (filter === 'wants_reply') return Boolean(m.wantsResponse);
    if (filter === 'audience') return m.type === 'audience';
    if (filter === 'contact') return m.type === 'contact';
    if (filter === 'unread') return !m.isRead;
    return true;
  });

  const formatGender = (g?: string) => {
    if (!g) return null;
    const lower = g.toLowerCase();
    if (lower === 'male' || lower === 'erkek') return 'Erkek';
    if (lower === 'female' || lower === 'kadın' || lower === 'kadin') return 'Kadın';
    return g;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
          <Mail className="h-5 w-5 text-[#0F9EA8]" />
          <span>Gelen Mesajlar ({messages.length})</span>
        </h2>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: 'all', label: `Tümü (${messages.length})` },
              { key: 'wants_reply', label: `Yanıt İsteyenler (${wantsReplyCount})` },
              { key: 'audience', label: 'İzleyici Temsilcisi' },
              { key: 'contact', label: 'İletişim Formu' },
              { key: 'unread', label: `Okunmamış (${unreadCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`rounded-xl px-3 py-1.5 text-[11px] font-bold transition ${
                filter === tab.key
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center text-sm text-slate-500">
          {messages.length === 0
            ? 'Bu kanal için gelen mesaj bulunmuyor.'
            : 'Seçilen filtreye uygun mesaj bulunamadı.'}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((m) => {
            const genderLabel = formatGender(m.gender);
            const mailSubject = encodeURIComponent(
              m.type === 'audience'
                ? 'Semerkand TV — İzleyici Temsilcisi Yanıtı'
                : 'Semerkand TV — İletişim Yanıtı'
            );
            return (
              <div
                key={m.id}
                className={`rounded-2xl border p-5 shadow-sm transition ${
                  m.isRead
                    ? 'border-slate-200 bg-white'
                    : 'border-amber-300 bg-amber-50/40'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                          m.type === 'audience'
                            ? 'bg-purple-100 text-purple-700'
                            : 'bg-cyan-100 text-cyan-800'
                        }`}
                      >
                        {m.type === 'audience' ? 'İzleyici Temsilcisi' : 'İletişim Formu'}
                      </span>

                      {m.wantsResponse ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-900">
                          <Reply className="h-3 w-3" />
                          <span>Yanıt İstiyor</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-500">
                          <MessageSquareOff className="h-3 w-3" />
                          <span>Yanıt İstemiyor</span>
                        </span>
                      )}

                      {genderLabel && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
                          <User className="h-3 w-3" />
                          <span>{genderLabel}</span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                      <span className="font-extrabold text-sm text-slate-900">{m.fullName}</span>
                      <a
                        href={`mailto:${m.email}?subject=${mailSubject}`}
                        className="text-xs font-medium text-[#0F9EA8] hover:underline"
                      >
                        {m.email}
                      </a>
                      {m.phone && (
                        <a
                          href={`tel:${m.phone}`}
                          className="text-xs text-slate-500 hover:text-slate-900 hover:underline"
                        >
                          • {m.phone}
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {m.wantsResponse && m.email && (
                      <a
                        href={`mailto:${m.email}?subject=${mailSubject}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0F9EA8] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#0B858E]"
                      >
                        <Reply className="h-3.5 w-3.5" />
                        <span>E-posta ile Yanıtla</span>
                      </a>
                    )}
                    <button
                      onClick={() => toggleRead(m)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                    >
                      <CheckCheck className="h-3.5 w-3.5 text-emerald-600" />
                      {m.isRead ? 'Okunmadı Yap' : 'Okundu İşaretle'}
                    </button>
                    <button
                      onClick={() => remove(m.id)}
                      className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                      title="Mesajı Sil"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <p className="mt-3 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {m.message}
                </p>
                <p className="mt-2 text-[11px] text-slate-400">
                  {new Date(m.createdAt).toLocaleString('tr-TR')}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
