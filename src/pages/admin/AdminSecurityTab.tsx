import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldAlert,
  Ban,
  Unlock,
  RefreshCw,
  Monitor,
  Activity,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Clock,
  Globe,
  ChevronDown,
  ChevronUp,
  Search,
} from 'lucide-react';
import { SecurityOverview } from '../../types';
import { apiFetch } from '../../utils/api';

interface AdminSecurityTabProps {
  onNotify: (msg: string) => void;
}

const EVENT_LABELS: Record<string, { label: string; badge: string }> = {
  login_success: { label: 'Başarılı Giriş', badge: 'bg-emerald-100 text-emerald-700' },
  login_failed: { label: 'Hatalı Şifre', badge: 'bg-amber-100 text-amber-800' },
  email_denied: { label: 'Yetkisiz E-posta', badge: 'bg-rose-100 text-rose-700' },
  auto_blocked: { label: 'Otomatik Engel', badge: 'bg-rose-600 text-white' },
  manual_block: { label: 'Manuel Engel', badge: 'bg-rose-600 text-white' },
  blocked_request: { label: 'Engelli İstek', badge: 'bg-rose-100 text-rose-800' },
  rate_limited: { label: 'Hız Sınırı Aşımı', badge: 'bg-orange-100 text-orange-800' },
  unblocked: { label: 'Engel Kaldırıldı', badge: 'bg-teal-100 text-teal-800' },
  logout: { label: 'Çıkış', badge: 'bg-slate-100 text-slate-600' },
  user_created: { label: 'Kullanıcı Eklendi', badge: 'bg-cyan-100 text-cyan-800' },
  user_updated: { label: 'Kullanıcı Güncellendi', badge: 'bg-cyan-100 text-cyan-800' },
  user_deleted: { label: 'Kullanıcı Silindi', badge: 'bg-amber-100 text-amber-800' },
  user_password_reset: { label: 'Şifre Sıfırlandı', badge: 'bg-amber-100 text-amber-800' },
  password_changed: { label: 'Şifre Değişti', badge: 'bg-emerald-100 text-emerald-700' },
  profile_updated: { label: 'Profil Güncellendi', badge: 'bg-slate-100 text-slate-700' },
  logs_cleared: { label: 'Log Temizlendi', badge: 'bg-slate-100 text-slate-600' },
};

export const AdminSecurityTab: React.FC<AdminSecurityTabProps> = ({ onNotify }) => {
  const [data, setData] = useState<SecurityOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Manual block form
  const [blockIp, setBlockIp] = useState('');
  const [blockReason, setBlockReason] = useState('');
  const [blockDuration, setBlockDuration] = useState<string>('60');
  const [blocking, setBlocking] = useState(false);

  // Log filter
  const [logFilter, setLogFilter] = useState<'all' | 'critical' | 'auth' | 'success'>('all');
  const [expandedIp, setExpandedIp] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const res = await apiFetch<SecurityOverview>('/api/admin/security/overview', {}, true);
      setData(res);
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Güvenlik verileri alınamadı.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
    const timer = window.setInterval(loadOverview, 10000);
    return () => window.clearInterval(timer);
  }, [loadOverview]);

  const handleManualBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setBlocking(true);
    setError(null);
    try {
      const durationMinutes = blockDuration === 'permanent' ? 0 : Number(blockDuration);
      const res = await apiFetch<{ ok: boolean; message: string }>(
        '/api/admin/security/blocks',
        {
          method: 'POST',
          body: JSON.stringify({
            ip: blockIp.trim(),
            reason: blockReason.trim() || 'Yönetici tarafından engellendi',
            durationMinutes,
          }),
        },
        true
      );
      setBlockIp('');
      setBlockReason('');
      onNotify(res.message);
      loadOverview();
    } catch (err: any) {
      setError(err.message || 'IP engellenemedi.');
    } finally {
      setBlocking(false);
    }
  };

  const handleQuickBlock = async (ip: string, device: string) => {
    if (!window.confirm(`${ip} (${device}) adresini 24 saat boyunca engellemek istiyor musunuz?`)) {
      return;
    }
    setError(null);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>(
        '/api/admin/security/blocks',
        {
          method: 'POST',
          body: JSON.stringify({
            ip,
            reason: `Canlı izlemeden manuel engellendi (${device})`,
            durationMinutes: 60 * 24,
          }),
        },
        true
      );
      onNotify(res.message);
      loadOverview();
    } catch (err: any) {
      setError(err.message || 'IP engellenemedi.');
    }
  };

  const handleUnblock = async (ip: string) => {
    setError(null);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>(
        `/api/admin/security/blocks/${encodeURIComponent(ip)}`,
        { method: 'DELETE' },
        true
      );
      onNotify(res.message);
      loadOverview();
    } catch (err: any) {
      setError(err.message || 'Engel kaldırılamadı.');
    }
  };

  const handleClearLogs = async () => {
    if (!window.confirm('Tüm güvenlik log kayıtları temizlensin mi?')) return;
    try {
      await apiFetch('/api/admin/security/logs', { method: 'DELETE' }, true);
      onNotify('Güvenlik logları temizlendi.');
      loadOverview();
    } catch (err: any) {
      setError(err.message || 'Loglar temizlenemedi.');
    }
  };

  const filteredLogs = (data?.logs || []).filter((l) => {
    if (logFilter === 'critical') {
      return l.severity === 'critical' || l.event === 'auto_blocked' || l.event === 'manual_block' || l.event === 'rate_limited';
    }
    if (logFilter === 'auth') {
      return l.event === 'login_failed' || l.event === 'email_denied' || l.event === 'blocked_request';
    }
    if (logFilter === 'success') {
      return l.event === 'login_success';
    }
    return true;
  });

  if (loading && !data) {
    return (
      <div className="rounded-2xl bg-white p-12 text-center text-sm font-semibold text-slate-500 shadow-sm">
        Güvenlik ve trafik verileri yükleniyor...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + Auto-block explanation */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-600 to-amber-500 text-white shadow">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Güvenlik Duvarı, Canlı İstekler &amp; Otomatik IP Engelleme
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                15 dakikada <strong>5 hatalı e-posta/şifre denemesi</strong> veya <strong>3 hız sınırı aşımı</strong> yapan IP adresleri otomatik olarak <strong>60 dakika</strong> engellenir. Aşağıdan anlık istekleri, cihaz bilgilerini görüp manuel engelleyebilir veya engeli kaldırabilirsiniz.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {data?.yourIp && (
              <span className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-bold text-emerald-800 font-mono">
                Sizin IP: {data.yourIp}
              </span>
            )}
            <button
              type="button"
              onClick={loadOverview}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Yenile</span>
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <p className="text-[10px] font-bold uppercase text-slate-500">Canlı İstek (15 dk)</p>
            <p className="mt-1 text-xl font-extrabold text-slate-900">
              {data?.stats.totalRequests15m ?? 0}
            </p>
            <p className="text-[11px] text-slate-500">{data?.stats.activeIps15m ?? 0} farklı IP</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <p className="text-[10px] font-bold uppercase text-slate-500">Hatalı Deneme (24 sa)</p>
            <p className="mt-1 text-xl font-extrabold text-amber-600">
              {data?.stats.failedAuth24h ?? 0}
            </p>
            <p className="text-[11px] text-slate-500">Yetkisiz e-posta / şifre</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <p className="text-[10px] font-bold uppercase text-slate-500">Aktif Engelli IP</p>
            <p className="mt-1 text-xl font-extrabold text-rose-600">
              {data?.stats.activeBlocks ?? 0}
            </p>
            <p className="text-[11px] text-slate-500">Otomatik + Manuel</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <p className="text-[10px] font-bold uppercase text-slate-500">Kayıtlı Güvenlik Olayı</p>
            <p className="mt-1 text-xl font-extrabold text-[#0F9EA8]">
              {data?.stats.totalLogs ?? 0}
            </p>
            <p className="text-[11px] text-slate-500">Son 500 olay saklanır</p>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* BLOCKED IPS & MANUAL BLOCK FORM */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <Ban className="h-4 w-4 text-rose-600" />
            <span>Engellenen IP Adresleri &amp; Engel Yönetimi ({data?.blockedIps.length ?? 0})</span>
          </h3>
        </div>

        {/* Manual Block Bar */}
        <form onSubmit={handleManualBlock} className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <input
            type="text"
            required
            value={blockIp}
            onChange={(e) => setBlockIp(e.target.value)}
            placeholder="Engellenecek IP (ör. 185.12.34.56)"
            className="sm:col-span-3 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-mono outline-none focus:border-rose-500"
          />
          <input
            type="text"
            value={blockReason}
            onChange={(e) => setBlockReason(e.target.value)}
            placeholder="Engelleme sebebi (isteğe bağlı)"
            className="sm:col-span-4 rounded-xl border border-slate-300 px-3.5 py-2 text-xs outline-none focus:border-rose-500"
          />
          <select
            value={blockDuration}
            onChange={(e) => setBlockDuration(e.target.value)}
            className="sm:col-span-3 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-rose-500"
          >
            <option value="60">1 Saat</option>
            <option value="1440">24 Saat</option>
            <option value="10080">7 Gün</option>
            <option value="permanent">Kalıcı Engel</option>
          </select>
          <button
            type="submit"
            disabled={blocking}
            className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white shadow hover:bg-rose-700 disabled:opacity-60"
          >
            <Ban className="h-3.5 w-3.5" />
            <span>{blocking ? '...' : 'IP Engelle'}</span>
          </button>
        </form>

        {/* Active Blocks Table */}
        {data && data.blockedIps.length > 0 ? (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5">IP Adresi</th>
                  <th className="px-4 py-2.5">Tür &amp; Sebep</th>
                  <th className="px-4 py-2.5">Cihaz / E-posta</th>
                  <th className="px-4 py-2.5">Bitiş</th>
                  <th className="px-4 py-2.5 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.blockedIps.map((b) => (
                  <tr key={b.ip} className="hover:bg-rose-50/30">
                    <td className="px-4 py-3 font-mono font-extrabold text-rose-700">{b.ip}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`mr-2 inline-block rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          b.autoBlocked
                            ? 'bg-rose-600 text-white'
                            : 'bg-slate-800 text-white'
                        }`}
                      >
                        {b.autoBlocked ? 'Otomatik' : 'Manuel'}
                      </span>
                      <span className="text-slate-700">{b.reason}</span>
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-600">
                      <p>{b.lastDevice || '-'}</p>
                      {b.lastEmail && <p className="font-mono text-slate-400">{b.lastEmail}</p>}
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-600">
                      {b.expiresAt ? (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3 text-amber-600" />
                          {new Date(b.expiresAt).toLocaleString('tr-TR')}
                        </span>
                      ) : (
                        <span className="font-extrabold text-rose-700">Kalıcı</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleUnblock(b.ip)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-emerald-700"
                      >
                        <Unlock className="h-3.5 w-3.5" />
                        <span>Engeli Kaldır</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>Şu an engelli IP adresi bulunmuyor.</span>
          </div>
        )}
      </div>

      {/* LIVE INCOMING REQUESTS & DEVICES */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <Activity className="h-4 w-4 text-[#0F9EA8]" />
            <span>Gelen İstekler, Cihazlar ve IP Adresleri (Canlı)</span>
          </h3>
          <span className="text-[11px] font-semibold text-slate-500">
            Son 30 dakikada aktif istemciler
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3">IP Adresi</th>
                <th className="px-4 py-3">Cihaz / Tarayıcı</th>
                <th className="px-4 py-3">İstek / Hata</th>
                <th className="px-4 py-3">Son İstek</th>
                <th className="px-5 py-3 text-right">Erişim</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.liveClients || []).map((c) => {
                const isExpanded = expandedIp === c.ip;
                const behaviorBadgeCls =
                  c.behaviorLevel === 'suspicious'
                    ? 'bg-rose-100 text-rose-700 border-rose-200'
                    : c.behaviorLevel === 'bot'
                      ? 'bg-amber-100 text-amber-800 border-amber-200'
                      : c.behaviorLevel === 'admin'
                        ? 'bg-purple-100 text-purple-700 border-purple-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200';
                return (
                  <React.Fragment key={c.ip}>
                    <tr className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono font-bold text-slate-900">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Globe className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span>{c.ip}</span>
                          {c.country && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-sans text-[10px] font-extrabold text-slate-600">
                              {c.country}
                            </span>
                          )}
                          {c.isYou && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-sans text-[10px] font-extrabold text-emerald-700">
                              Siz
                            </span>
                          )}
                          {c.isBlocked && (
                            <span className="rounded-full bg-rose-600 px-2 py-0.5 font-sans text-[10px] font-extrabold text-white">
                              Engelli
                            </span>
                          )}
                        </div>
                        {c.behaviorLabel && (
                          <span
                            className={`mt-1 inline-block rounded-full border px-2 py-0.5 font-sans text-[10px] font-bold ${behaviorBadgeCls}`}
                          >
                            {c.behaviorLabel}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3" title={c.userAgent}>
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                          <Monitor className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span>{c.device}</span>
                        </span>
                        <p className="max-w-[260px] truncate text-[10px] text-slate-400">
                          {c.userAgent || '-'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-extrabold text-slate-800">{c.requestCount}</span>{' '}
                        <span className="text-slate-400">istek</span>
                        {c.failedCount > 0 && (
                          <span className="ml-2 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold text-rose-700">
                            {c.failedCount} hata
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-600">
                        <p className="font-mono text-slate-800">{c.lastPath}</p>
                        <p className="text-slate-400">
                          {new Date(c.lastSeenAt).toLocaleTimeString('tr-TR')}
                        </p>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setExpandedIp(isExpanded ? null : c.ip)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                          >
                            <Search className="h-3 w-3" />
                            <span>Detay</span>
                            {isExpanded ? (
                              <ChevronUp className="h-3 w-3" />
                            ) : (
                              <ChevronDown className="h-3 w-3" />
                            )}
                          </button>
                          {!c.isYou &&
                            (c.isBlocked ? (
                              <button
                                type="button"
                                onClick={() => handleUnblock(c.ip)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                              >
                                <Unlock className="h-3 w-3" /> Kaldır
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleQuickBlock(c.ip, c.device)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-600 hover:text-white"
                              >
                                <Ban className="h-3 w-3" /> Engelle
                              </button>
                            ))}
                        </div>
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bg-slate-50/90">
                        <td colSpan={5} className="px-6 py-4 space-y-4">
                          {/* Analysis & Client Metadata */}
                          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                            <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5">
                              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                                Davranış Analizi (Ne Yapmaya Çalışıyor?)
                              </p>
                              <p className="text-xs font-extrabold text-slate-900">
                                {c.behaviorLabel || 'Normal Ziyaretçi'}
                              </p>
                              <p className="text-[11px] text-slate-600">{c.behaviorDetail}</p>
                              <div className="pt-1 text-[11px] text-slate-500 space-y-0.5">
                                <p>
                                  <strong>İlk Görülme:</strong>{' '}
                                  {new Date(c.firstSeenAt).toLocaleString('tr-TR')}
                                </p>
                                {c.acceptLanguage && (
                                  <p>
                                    <strong>Dil:</strong> {c.acceptLanguage}
                                  </p>
                                )}
                                {c.referer && (
                                  <p className="truncate" title={c.referer}>
                                    <strong>Yönlendiren (Referer):</strong> {c.referer}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
                              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                                En Çok İstediği Uçlar &amp; Tam User-Agent
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {(c.topPaths || []).map((tp) => (
                                  <span
                                    key={tp.path}
                                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[10px] font-bold text-slate-700"
                                  >
                                    {tp.path}{' '}
                                    <span className="text-[#0F9EA8]">({tp.count}x)</span>
                                  </span>
                                ))}
                              </div>
                              <p className="break-all rounded-lg bg-slate-900 p-2 font-mono text-[10px] text-slate-200">
                                {c.userAgent || 'User-Agent başlığı gönderilmedi'}
                              </p>
                            </div>
                          </div>

                          {/* Recent Individual Requests Table */}
                          {c.recentRequests && c.recentRequests.length > 0 && (
                            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                              <div className="border-b border-slate-100 bg-slate-50 px-3.5 py-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                                Son {c.recentRequests.length} İstek Geçmişi
                              </div>
                              <div className="max-h-56 overflow-auto">
                                <table className="w-full text-left text-[11px]">
                                  <thead className="bg-slate-50/70 text-[10px] uppercase text-slate-400 border-b border-slate-100">
                                    <tr>
                                      <th className="px-3 py-1.5">Saat</th>
                                      <th className="px-3 py-1.5">Metot</th>
                                      <th className="px-3 py-1.5">İstenen Yol / Sorgu</th>
                                      <th className="px-3 py-1.5">Yanıt</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100 font-mono">
                                    {c.recentRequests.map((r, idx) => (
                                      <tr key={`${r.ts}-${idx}`}>
                                        <td className="px-3 py-1.5 whitespace-nowrap text-slate-500">
                                          {new Date(r.ts).toLocaleTimeString('tr-TR')}
                                        </td>
                                        <td className="px-3 py-1.5 font-bold text-slate-700">
                                          {r.method}
                                        </td>
                                        <td className="px-3 py-1.5 text-slate-800 break-all">
                                          {r.path}
                                          {r.query && (
                                            <span className="text-[#0F9EA8]">{r.query}</span>
                                          )}
                                        </td>
                                        <td className="px-3 py-1.5 whitespace-nowrap">
                                          <span
                                            className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                                              r.status >= 400
                                                ? 'bg-rose-100 text-rose-700'
                                                : r.status >= 200 && r.status < 300
                                                  ? 'bg-emerald-100 text-emerald-700'
                                                  : 'bg-slate-100 text-slate-600'
                                            }`}
                                          >
                                            {r.status || '...'}
                                          </span>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* SECURITY EVENT LOGS */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <h3 className="text-sm font-extrabold text-slate-900">
            Güvenlik Olay Kayıtları ({filteredLogs.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { k: 'all', label: 'Tümü' },
                { k: 'critical', label: 'Engeller & Kritik' },
                { k: 'auth', label: 'Hatalı Girişler' },
                { k: 'success', label: 'Başarılı Girişler' },
              ] as const
            ).map((f) => (
              <button
                key={f.k}
                type="button"
                onClick={() => setLogFilter(f.k)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                  logFilter === f.k
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
            <button
              type="button"
              onClick={handleClearLogs}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:border-rose-300 hover:text-rose-600"
            >
              <Trash2 className="h-3 w-3" />
              <span>Temizle</span>
            </button>
          </div>
        </div>

        <div className="max-h-[420px] overflow-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-slate-50 text-[11px] uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5">Tarih / Saat</th>
                <th className="px-4 py-2.5">Olay</th>
                <th className="px-4 py-2.5">IP &amp; Cihaz</th>
                <th className="px-4 py-2.5">E-posta &amp; Detay</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-slate-400">
                    Seçilen filtreye uygun kayıt bulunamadı.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const meta = EVENT_LABELS[log.event] || {
                    label: log.event,
                    badge: 'bg-slate-100 text-slate-700',
                  };
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 whitespace-nowrap text-[11px] text-slate-500 font-mono">
                        {new Date(log.ts).toLocaleString('tr-TR')}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${meta.badge}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-[11px]">
                        <p className="font-mono font-bold text-slate-800">{log.ip}</p>
                        <p className="text-slate-500">{log.device}</p>
                      </td>
                      <td className="px-4 py-2.5 text-[11px]">
                        {log.email && (
                          <span className="mr-2 font-mono font-bold text-slate-800">
                            {log.email}
                          </span>
                        )}
                        <span className="text-slate-600">{log.detail}</span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
