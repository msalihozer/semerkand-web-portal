import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutDashboard,
  FileSpreadsheet,
  Radio,
  Image,
  FolderTree,
  Tv2,
  Film,
  LayoutPanelTop,
  Mail,
  LogOut,
  ExternalLink,
  CheckCircle2,
  ShieldCheck,
  ShieldAlert,
  Globe,
  Sparkles,
  UserCog,
  Users,
} from 'lucide-react';
import {
  AdminUser,
  Category,
  ChannelConfig,
  ChannelId,
  CorporatePage,
  Episode,
  InboxMessage,
  Program,
  ScheduleEntry,
  SliderItem,
} from '../../types';
import { apiFetch } from '../../utils/api';
import { AdminLogin, ForcePasswordChangeScreen } from './AdminLogin';
import { AdminAccountTab } from './AdminAccountTab';
import { AdminUsersTab } from './AdminUsersTab';
import { AdminSecurityTab } from './AdminSecurityTab';
import { ScheduleExcelTab } from './ScheduleExcelTab';
import {
  SlidersManager,
  CategoriesManager,
  ProgramsManager,
  EpisodesManager,
} from './ContentManagersTab';
import {
  LiveSettingsManager,
  FooterBuilderManager,
  InboxManager,
} from './LiveAndFooterTab';
import { PortalLandingTab } from './PortalLandingTab';

type TabKey =
  | 'overview'
  | 'landing'
  | 'live'
  | 'schedule'
  | 'sliders'
  | 'categories'
  | 'programs'
  | 'episodes'
  | 'footer'
  | 'inbox'
  | 'users'
  | 'security'
  | 'account';

interface AdminOverview {
  channel: ChannelConfig;
  sliders: SliderItem[];
  categories: Category[];
  programs: Program[];
  episodes: Episode[];
  schedules: ScheduleEntry[];
  pages: CorporatePage[];
  messages: InboxMessage[];
  stats: {
    sliders: number;
    categories: number;
    programs: number;
    episodes: number;
    schedules: number;
    unreadMessages: number;
  };
}

export const AdminDashboard: React.FC = () => {
  const [authChecking, setAuthChecking] = useState(true);
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [activeChannel, setActiveChannel] = useState<ChannelId>('hd');
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const authed = Boolean(adminUser);

  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => {
      document.head.removeChild(meta);
    };
  }, []);

  useEffect(() => {
    apiFetch<{ user: AdminUser }>('/api/auth/me', {}, true)
      .then((res) => setAdminUser(res.user))
      .catch(() => setAdminUser(null))
      .finally(() => setAuthChecking(false));
  }, []);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3800);
  }, []);

  const fetchOverview = useCallback(async () => {
    if (!authed || adminUser?.mustChangePassword) return;
    setLoading(true);
    try {
      const data = await apiFetch<AdminOverview>(
        `/api/admin/overview/${activeChannel}`,
        {},
        true
      );
      setOverview(data);
    } catch (err: any) {
      if (err.status === 401 || err.message?.includes('Yetkilendirme') || err.message?.includes('Oturum')) {
        setAdminUser(null);
        setOverview(null);
      }
    } finally {
      setLoading(false);
    }
  }, [authed, adminUser?.mustChangePassword, activeChannel]);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' }, true);
    } catch {
      // Clear client state even if server call fails
    }
    setAdminUser(null);
    setOverview(null);
  };

  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#061824] text-sm font-semibold text-cyan-100">
        Oturum doğrulanıyor...
      </div>
    );
  }

  if (!authed) {
    return <AdminLogin onSuccess={(user) => setAdminUser(user)} />;
  }

  if (adminUser?.mustChangePassword) {
    return (
      <ForcePasswordChangeScreen
        user={adminUser}
        onComplete={(updated) => {
          setAdminUser(updated);
          notify('Şifreniz belirlendi! Yönetim paneline hoş geldiniz.');
        }}
        onLogout={handleLogout}
      />
    );
  }

  const isWay = activeChannel === 'way';
  const channelLabel = isWay ? 'SEMERKAND WAY' : 'SEMERKAND HD';

  const navItems: { key: TabKey; label: string; icon: React.ComponentType<any>; badge?: number }[] = [
    { key: 'overview', label: 'Genel Bakış', icon: LayoutDashboard },
    { key: 'landing', label: 'Giriş Ekranı (Karşılama)', icon: Sparkles },
    { key: 'live', label: 'Canlı Yayın & Kanal', icon: Radio },
    { key: 'schedule', label: 'Haftalık Akış (Excel)', icon: FileSpreadsheet },
    { key: 'sliders', label: 'Anasayfa Slider', icon: Image },
    { key: 'categories', label: 'Kategoriler', icon: FolderTree },
    { key: 'programs', label: 'Programlar', icon: Tv2 },
    { key: 'episodes', label: 'Bölümler & Adresler', icon: Film },
    { key: 'footer', label: 'Dinamik Footer & Sayfalar', icon: LayoutPanelTop },
    {
      key: 'inbox',
      label: 'Gelen Mesajlar',
      icon: Mail,
      badge: overview?.stats.unreadMessages || 0,
    },
    { key: 'users', label: 'Kullanıcılar', icon: Users },
    { key: 'security', label: 'Güvenlik & Erişim', icon: ShieldAlert },
    { key: 'account', label: 'Hesap & Güvenlik', icon: UserCog },
  ];

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col">
      {/* UNMISTAKABLE ACTIVE CHANNEL CONTEXT BAR (Pinned at very top) */}
      <div
        className={`sticky top-0 z-40 transition-colors duration-300 shadow-md ${
          isWay
            ? 'bg-gradient-to-r from-[#061826] via-[#0E3147] to-[#0B4F5A] text-white border-b-4 border-teal-400'
            : 'bg-gradient-to-r from-[#0A6E77] via-[#0F9EA8] to-[#13B3BE] text-white border-b-4 border-amber-400'
        }`}
      >
        <div className="mx-auto flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Active Channel Identity Indicator */}
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 p-1 backdrop-blur-md border border-white/20">
              <img
                src={isWay ? '/assets/brand/semerkand-way-animated.webp' : '/assets/brand/semerkand-hd-animated.webp'}
                alt={channelLabel}
                className="h-full w-auto object-contain"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-extrabold tracking-widest uppercase ${
                    isWay ? 'bg-teal-400 text-slate-950' : 'bg-amber-400 text-slate-950'
                  }`}
                >
                  <ShieldCheck className="h-3 w-3" />
                  AKTİF İŞLEM KANALI
                </span>
                <span className="text-sm sm:text-base font-extrabold tracking-tight">
                  {channelLabel}
                </span>
              </div>
              <p className="text-[11px] text-white/85">
                Şu an yalnızca <strong>{channelLabel}</strong> kanalının içerik, akış ve footer ayarlarını düzenliyorsunuz.
              </p>
            </div>
          </div>

          {/* Big Clear Channel Switcher */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-xl bg-black/30 p-1 border border-white/15 backdrop-blur-md">
              <button
                onClick={() => setActiveChannel('hd')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-extrabold transition-all ${
                  !isWay
                    ? 'bg-amber-400 text-slate-950 shadow-md'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                <Tv2 className="h-3.5 w-3.5" />
                <span>SEMERKAND HD</span>
              </button>
              <button
                onClick={() => setActiveChannel('way')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-extrabold transition-all ${
                  isWay
                    ? 'bg-teal-400 text-slate-950 shadow-md'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                <span>SEMERKAND WAY</span>
              </button>
            </div>

            <Link
              to={`/${activeChannel}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/25"
            >
              <span>Siteyi Gör</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>

            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-xl bg-black/30 px-3 py-2 text-xs font-bold text-white/90 hover:bg-rose-600"
              title="Çıkış Yap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Çıkış</span>
            </button>
          </div>
        </div>
      </div>

      {/* TOAST NOTIFICATION */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-2xl bg-slate-950 px-5 py-3.5 text-xs font-bold text-white shadow-2xl border border-emerald-400/40">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      {/* BODY: SIDEBAR + WORKSPACE */}
      <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col lg:flex-row gap-6 p-4 sm:p-6">
        {/* Sidebar */}
        <aside className="lg:w-64 shrink-0">
          <div
            className={`rounded-2xl border bg-white p-3 shadow-sm sticky top-24 border-t-4 ${
              isWay ? 'border-t-teal-500 border-slate-200' : 'border-t-amber-400 border-slate-200'
            }`}
          >
            <div className="mb-3 px-2 pt-1 pb-2 border-b border-slate-100">
              <p className="text-[10px] font-extrabold tracking-widest uppercase text-slate-400">
                Yönetim Menüsü
              </p>
              <p
                className={`text-xs font-extrabold mt-0.5 ${
                  isWay ? 'text-[#0E3147]' : 'text-[#0F9EA8]'
                }`}
              >
                {channelLabel}
              </p>
            </div>

            <nav className="space-y-1">
              {navItems.map((item) => {
                const active = activeTab === item.key;
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    onClick={() => setActiveTab(item.key)}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs font-bold transition ${
                      active
                        ? isWay
                          ? 'bg-[#0E3147] text-white shadow-sm'
                          : 'bg-[#0F9EA8] text-white shadow-sm'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.badge ? (
                      <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-extrabold text-white">
                        {item.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 min-w-0">
          {loading && !overview ? (
            <div className="rounded-2xl bg-white p-16 text-center text-sm font-semibold text-slate-500 shadow-sm">
              {channelLabel} verileri yükleniyor...
            </div>
          ) : overview ? (
            <>
              {activeTab === 'overview' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                    {[
                      { label: 'Slider', val: overview.stats.sliders, tab: 'sliders' as TabKey },
                      { label: 'Kategori', val: overview.stats.categories, tab: 'categories' as TabKey },
                      { label: 'Program', val: overview.stats.programs, tab: 'programs' as TabKey },
                      { label: 'Bölüm', val: overview.stats.episodes, tab: 'episodes' as TabKey },
                      { label: 'Akış Kaydı', val: overview.stats.schedules, tab: 'schedule' as TabKey },
                      { label: 'Okunmamış Mesaj', val: overview.stats.unreadMessages, tab: 'inbox' as TabKey },
                    ].map((card) => (
                      <button
                        key={card.label}
                        onClick={() => setActiveTab(card.tab)}
                        className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-[#0F9EA8]"
                      >
                        <p className="text-[11px] font-bold text-slate-500">{card.label}</p>
                        <p className="mt-1 text-2xl font-extrabold text-slate-900">{card.val}</p>
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                      <h3 className="text-base font-extrabold text-slate-900">
                        Hızlı İşlemler ({channelLabel})
                      </h3>
                      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                          onClick={() => setActiveTab('schedule')}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-left hover:border-[#0F9EA8]"
                        >
                          <FileSpreadsheet className="h-5 w-5 text-[#0F9EA8]" />
                          <p className="mt-2 text-xs font-extrabold">Excel Yayın Akışı Yükle</p>
                          <p className="text-[11px] text-slate-500">Haftalık .xlsx dosyasını aktar</p>
                        </button>
                        <button
                          onClick={() => setActiveTab('live')}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-left hover:border-red-400"
                        >
                          <Radio className="h-5 w-5 text-red-600" />
                          <p className="mt-2 text-xs font-extrabold">Canlı Yayın URL Güncelle</p>
                          <p className="text-[11px] text-slate-500">HLS / MP4 / YouTube adresi</p>
                        </button>
                        <button
                          onClick={() => setActiveTab('episodes')}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-left hover:border-amber-400"
                        >
                          <Film className="h-5 w-5 text-amber-500" />
                          <p className="mt-2 text-xs font-extrabold">Yeni Bölüm &amp; Adres Ekle</p>
                          <p className="text-[11px] text-slate-500">Video içerik arşivini yönet</p>
                        </button>
                        <button
                          onClick={() => setActiveTab('footer')}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-left hover:border-teal-500"
                        >
                          <LayoutPanelTop className="h-5 w-5 text-teal-600" />
                          <p className="mt-2 text-xs font-extrabold">Dinamik Footer Düzenle</p>
                          <p className="text-[11px] text-slate-500">Linkler, frekans ve sosyal medya</p>
                        </button>
                        <button
                          onClick={() => setActiveTab('landing')}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-left hover:border-amber-400 sm:col-span-2"
                        >
                          <Sparkles className="h-5 w-5 text-amber-500" />
                          <p className="mt-2 text-xs font-extrabold">Çapraz Giriş Ekranı Görselleri &amp; Yazıları</p>
                          <p className="text-[11px] text-slate-500">Arka plan fotoğrafı, logolar, filigran ve yazıları düzenle</p>
                        </button>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-extrabold text-slate-900">Aktif Yayın Bilgisi</h3>
                        <button
                          onClick={() => setActiveTab('live')}
                          className="rounded-lg bg-[#0F9EA8]/10 px-3 py-1.5 text-[11px] font-extrabold text-[#0F9EA8] hover:bg-[#0F9EA8] hover:text-white transition"
                        >
                          Adresleri Düzenle
                        </button>
                      </div>
                      <dl className="mt-4 space-y-2.5 text-xs">
                        <div className="flex justify-between gap-2 border-b border-slate-100 pb-2">
                          <dt className="font-bold text-slate-500">Kanal Adı</dt>
                          <dd className="font-extrabold text-slate-900">{overview.channel.name}</dd>
                        </div>
                        <div className="flex justify-between gap-2 border-b border-slate-100 pb-2">
                          <dt className="font-bold text-slate-500">Aktif Hafta</dt>
                          <dd className="font-semibold text-slate-800">{overview.channel.scheduleWeekTitle}</dd>
                        </div>
                        <div className="flex justify-between gap-2 border-b border-slate-100 pb-2">
                          <dt className="font-bold text-slate-500 shrink-0">Yayın Kaynağı</dt>
                          <dd className="font-extrabold text-slate-900">
                            {overview.channel.liveSourceType === 'cdn'
                              ? 'CDN / Kiloview (HLS)'
                              : 'YouTube Canlı Yayın'}
                          </dd>
                        </div>
                        {overview.channel.liveSourceType === 'cdn' ? (
                          <>
                            <div className="flex justify-between gap-2 border-b border-slate-100 pb-2">
                              <dt className="font-bold text-slate-500 shrink-0">Birincil Yayın URL</dt>
                              <dd className="max-w-[280px] truncate font-mono text-slate-700" title={overview.channel.liveStreamUrl}>
                                {overview.channel.liveStreamUrl}
                              </dd>
                            </div>
                            <div className="flex justify-between gap-2 border-b border-slate-100 pb-2">
                              <dt className="font-bold text-slate-500 shrink-0">Yedek Yayın URL</dt>
                              <dd className="max-w-[280px] truncate font-mono text-slate-700" title={overview.channel.liveBackupUrl || 'Tanımlı değil'}>
                                {overview.channel.liveBackupUrl || 'Tanımlı değil'}
                              </dd>
                            </div>
                          </>
                        ) : (
                          <div className="flex justify-between gap-2 border-b border-slate-100 pb-2">
                            <dt className="font-bold text-slate-500 shrink-0">YouTube Canlı URL</dt>
                            <dd
                              className="max-w-[280px] truncate font-mono text-slate-700"
                              title={overview.channel.liveYoutubeUrl || 'Henüz girilmedi'}
                            >
                              {overview.channel.liveYoutubeUrl || 'Henüz girilmedi (Adresleri Düzenle)'}
                            </dd>
                          </div>
                        )}
                        <div className="flex justify-between gap-2">
                          <dt className="font-bold text-slate-500">Durum</dt>
                          <dd className="font-extrabold text-emerald-600">
                            {overview.channel.isLiveActive ? 'Yayında (Aktif)' : 'Pasif'}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'landing' && (
                <PortalLandingTab activeChannel={activeChannel} onNotify={notify} />
              )}

              {activeTab === 'live' && (
                <LiveSettingsManager
                  channel={overview.channel}
                  onRefresh={fetchOverview}
                  onNotify={notify}
                />
              )}

              {activeTab === 'schedule' && (
                <ScheduleExcelTab
                  channelId={activeChannel}
                  channelName={channelLabel}
                  weekTitle={overview.channel.scheduleWeekTitle}
                  schedules={overview.schedules}
                  onRefresh={fetchOverview}
                  onNotify={notify}
                />
              )}

              {activeTab === 'sliders' && (
                <SlidersManager
                  channelId={activeChannel}
                  sliders={overview.sliders}
                  onRefresh={fetchOverview}
                  onNotify={notify}
                />
              )}

              {activeTab === 'categories' && (
                <CategoriesManager
                  channelId={activeChannel}
                  categories={overview.categories}
                  onRefresh={fetchOverview}
                  onNotify={notify}
                />
              )}

              {activeTab === 'programs' && (
                <ProgramsManager
                  channelId={activeChannel}
                  categories={overview.categories}
                  programs={overview.programs}
                  onRefresh={fetchOverview}
                  onNotify={notify}
                />
              )}

              {activeTab === 'episodes' && (
                <EpisodesManager
                  channelId={activeChannel}
                  programs={overview.programs}
                  episodes={overview.episodes}
                  onRefresh={fetchOverview}
                  onNotify={notify}
                />
              )}

              {activeTab === 'footer' && (
                <FooterBuilderManager
                  channel={overview.channel}
                  pages={overview.pages}
                  onRefresh={fetchOverview}
                  onNotify={notify}
                />
              )}

              {activeTab === 'inbox' && (
                <InboxManager
                  channelId={activeChannel}
                  messages={overview.messages}
                  onRefresh={fetchOverview}
                  onNotify={notify}
                />
              )}

              {activeTab === 'users' && (
                <AdminUsersTab currentUser={adminUser} onNotify={notify} />
              )}

              {activeTab === 'security' && <AdminSecurityTab onNotify={notify} />}

              {activeTab === 'account' && (
                <AdminAccountTab
                  adminUser={adminUser}
                  onUserUpdated={setAdminUser}
                  onNotify={notify}
                />
              )}
            </>
          ) : null}
        </main>
      </div>
    </div>
  );
};
