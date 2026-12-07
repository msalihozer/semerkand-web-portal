import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Play,
  Radio,
  Calendar,
  Clock,
  Eye,
  ArrowRight,
  Tv2,
  Sparkles,
} from 'lucide-react';
import { useChannelData } from '../context/ChannelDataContext';
import { SmartMediaPlayer } from '../components/SmartMediaPlayer';
import { getCurrentHHMM, getTodayDayIndex, isSlotNow } from '../utils/api';

export const ChannelHome: React.FC = () => {
  const { channelId, data } = useChannelData();
  const [slideIdx, setSlideIdx] = useState(0);
  const [selectedSuggestedId, setSelectedSuggestedId] = useState<string>('');
  const [selectedPopularId, setSelectedPopularId] = useState<string>('');
  const [activeCategory, setActiveCategory] = useState<string>('all');

  const isWay = channelId === 'way';
  const base = `/${channelId}`;

  const sliders = data?.sliders || [];
  const programs = data?.programs || [];
  const categories = data?.categories || [];
  const episodes = data?.episodes || [];
  const schedules = data?.schedules || [];

  const suggested = useMemo(() => {
    const s = episodes.filter((e) => e.isSuggested);
    return s.length > 0 ? s : episodes.slice(0, 6);
  }, [episodes]);

  const popular = useMemo(() => {
    const p = [...episodes].sort((a, b) => (b.views || 0) - (a.views || 0));
    return p.slice(0, 6);
  }, [episodes]);

  useEffect(() => {
    setSlideIdx(0);
    setActiveCategory('all');
  }, [channelId]);

  useEffect(() => {
    if (suggested.length > 0 && !suggested.find((e) => e.id === selectedSuggestedId)) {
      setSelectedSuggestedId(suggested[0].id);
    }
  }, [suggested, selectedSuggestedId]);

  useEffect(() => {
    if (popular.length > 0 && !popular.find((e) => e.id === selectedPopularId)) {
      setSelectedPopularId(popular[0].id);
    }
  }, [popular, selectedPopularId]);

  // Auto-advance hero slider
  useEffect(() => {
    if (sliders.length <= 1) return;
    const t = window.setInterval(() => {
      setSlideIdx((i) => (i + 1) % sliders.length);
    }, 6500);
    return () => window.clearInterval(t);
  }, [sliders.length]);

  if (!data) return null;
  const { channel } = data;

  const todayIdx = getTodayDayIndex();
  const nowHHMM = getCurrentHHMM();
  const todaySchedule = schedules.filter((s) => s.dayIndex === todayIdx);
  const onAirIdx = Math.max(
    0,
    todaySchedule.findIndex((s) => isSlotNow(s.startTime, s.endTime, nowHHMM))
  );
  const upcomingStrip = todaySchedule.slice(onAirIdx, onAirIdx + 5);

  const filteredPrograms =
    activeCategory === 'all'
      ? programs
      : programs.filter((p) => p.categoryId === activeCategory);

  const activeSuggested = suggested.find((e) => e.id === selectedSuggestedId) || suggested[0];
  const activePopular = popular.find((e) => e.id === selectedPopularId) || popular[0];
  const currentSlide = sliders[slideIdx];

  return (
    <div>
      {/* 1. HERO SLIDER (100% Admin-Manageable — Zero Annoying Frequency Popup!) */}
      {sliders.length > 0 && currentSlide && (
        <section className="relative overflow-hidden bg-slate-950">
          <div className="relative h-[420px] sm:h-[480px] lg:h-[540px] w-full">
            {sliders.map((sl, idx) => (
              <div
                key={sl.id}
                className={`absolute inset-0 transition-opacity duration-700 ${
                  idx === slideIdx ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
                }`}
              >
                <img
                  src={sl.imageUrl}
                  alt={sl.title}
                  className="h-full w-full object-cover object-center"
                />
                <div
                  className={`absolute inset-0 ${
                    isWay
                      ? 'bg-gradient-to-r from-[#04101B]/95 via-[#071A2B]/70 to-transparent'
                      : 'bg-gradient-to-r from-slate-950/90 via-slate-950/55 to-transparent'
                  }`}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25" />

                <div className="absolute inset-0 mx-auto flex max-w-7xl flex-col justify-center px-5 sm:px-8">
                  <div className="max-w-2xl">
                    {sl.badge && (
                      <span
                        className={`mb-3 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[11px] font-extrabold tracking-widest uppercase ${
                          isWay
                            ? 'bg-teal-400/20 text-teal-300 border border-teal-400/35'
                            : 'bg-amber-400 text-slate-950'
                        }`}
                      >
                        <Sparkles className="h-3 w-3" />
                        {sl.badge}
                      </span>
                    )}
                    <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white drop-shadow-md">
                      {sl.title}
                    </h1>
                    {sl.subtitle && (
                      <p className="mt-3 text-sm sm:text-base text-slate-200/90 leading-relaxed max-w-xl">
                        {sl.subtitle}
                      </p>
                    )}
                    <div className="mt-6 flex flex-wrap items-center gap-3">
                      <Link
                        to={sl.linkUrl || `${base}/programlar`}
                        className={`inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-extrabold text-slate-950 shadow-lg transition-transform hover:-translate-y-0.5 ${
                          isWay
                            ? 'bg-teal-400 hover:bg-teal-300'
                            : 'bg-amber-400 hover:bg-amber-300'
                        }`}
                      >
                        <span>{sl.buttonText || 'İncele'}</span>
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                      <Link
                        to={`${base}/canli`}
                        className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-black/40 px-5 py-3 text-sm font-bold text-white backdrop-blur-md hover:bg-white/15"
                      >
                        <Radio className="h-4 w-4 text-red-400 animate-pulse" />
                        <span>Canlı Yayın</span>
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            ))}

            {/* Slider Controls */}
            {sliders.length > 1 && (
              <>
                <button
                  onClick={() => setSlideIdx((i) => (i - 1 + sliders.length) % sliders.length)}
                  aria-label="Önceki slayt"
                  className="absolute left-4 top-1/2 z-20 -translate-y-1/2 rounded-full border border-white/20 bg-black/45 p-2.5 text-white backdrop-blur-md transition hover:bg-black/75"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  onClick={() => setSlideIdx((i) => (i + 1) % sliders.length)}
                  aria-label="Sonraki slayt"
                  className="absolute right-4 top-1/2 z-20 -translate-y-1/2 rounded-full border border-white/20 bg-black/45 p-2.5 text-white backdrop-blur-md transition hover:bg-black/75"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
                <div className="absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 gap-2">
                  {sliders.map((s, idx) => (
                    <button
                      key={s.id}
                      onClick={() => setSlideIdx(idx)}
                      aria-label={`Slayt ${idx + 1}`}
                      className={`h-2 rounded-full transition-all ${
                        idx === slideIdx
                          ? isWay
                            ? 'w-8 bg-teal-400'
                            : 'w-8 bg-amber-400'
                          : 'w-2 bg-white/45 hover:bg-white/75'
                      }`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {/* 2. NOW ON AIR / TODAY'S BROADCAST STRIP */}
      <section
        className={`border-b ${
          isWay
            ? 'border-white/10 bg-[#0A1E30]'
            : 'border-slate-200 bg-white shadow-sm'
        }`}
      >
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
            <Link
              to={`${base}/canli`}
              className={`flex items-center gap-3 rounded-xl px-4 py-3 shrink-0 transition-transform hover:scale-[1.02] ${
                isWay
                  ? 'bg-gradient-to-r from-teal-500/20 to-cyan-500/10 border border-teal-400/30'
                  : 'bg-gradient-to-r from-[#0F9EA8] to-[#0B7A82] text-white'
              }`}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-600 text-white shadow-lg">
                <Radio className="h-5 w-5 animate-pulse" />
              </div>
              <div>
                <span className="block text-[10px] font-extrabold tracking-widest uppercase opacity-80">
                  ŞU AN YAYINDA
                </span>
                <span className="block text-sm font-extrabold">
                  {upcomingStrip[0]?.title || channel.liveTitle}
                </span>
              </div>
            </Link>

            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 overflow-x-auto">
              {upcomingStrip.slice(1, 5).map((slot) => (
                <div
                  key={slot.id}
                  className={`rounded-xl border px-3.5 py-2.5 ${
                    isWay
                      ? 'border-white/8 bg-white/[0.03]'
                      : 'border-slate-200/80 bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-sm font-extrabold tabular-nums ${
                        isWay ? 'text-teal-300' : 'text-[#0F9EA8]'
                      }`}
                    >
                      {slot.startTime}
                    </span>
                    <span className="text-[10px] font-semibold opacity-60 truncate">
                      {slot.categoryName}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs font-bold">{slot.title}</p>
                  {slot.subtitle && (
                    <p className="truncate text-[11px] opacity-65">{slot.subtitle}</p>
                  )}
                </div>
              ))}
            </div>

            <Link
              to={`${base}/yayin-akisi`}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-4 py-3 text-xs font-bold shrink-0 transition-colors ${
                isWay
                  ? 'border-white/15 bg-white/5 text-teal-300 hover:bg-white/10'
                  : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-[#0F9EA8] hover:text-[#0F9EA8]'
              }`}
            >
              <Calendar className="h-4 w-4" />
              <span>Tüm Akış</span>
            </Link>
          </div>
        </div>
      </section>

      {/* 3. ÖNERİLEN BÖLÜMLER (Interactive Player + Playlist) */}
      {activeSuggested && (
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              <span
                className={`text-xs font-extrabold tracking-[0.2em] uppercase ${
                  isWay ? 'text-teal-400' : 'text-[#0F9EA8]'
                }`}
              >
                Seçkin İçerikler
              </span>
              <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight">
                Önerilen Bölümler
              </h2>
            </div>
            <Link
              to={`${base}/programlar`}
              className={`inline-flex items-center gap-1 text-xs font-bold ${
                isWay ? 'text-amber-300 hover:text-amber-200' : 'text-[#0F9EA8] hover:underline'
              }`}
            >
              <span>Tüm Programlar</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <SmartMediaPlayer
                media={{
                  id: activeSuggested.id,
                  channelId,
                  title: activeSuggested.title,
                  subtitle: activeSuggested.description,
                  url: activeSuggested.videoUrl,
                  poster: activeSuggested.thumbnailUrl,
                  isLive: false,
                  originPath: base,
                }}
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1">
                <div>
                  <h3 className="text-base font-bold">{activeSuggested.title}</h3>
                  <p className="text-xs opacity-70 mt-0.5 line-clamp-2">
                    {activeSuggested.description}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs opacity-70 shrink-0">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" /> {activeSuggested.duration}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Eye className="h-3.5 w-3.5" /> {(activeSuggested.views || 0).toLocaleString('tr-TR')}
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 flex flex-col gap-2.5 max-h-[430px] overflow-y-auto pr-1">
              {suggested.map((ep) => {
                const isSel = ep.id === activeSuggested.id;
                return (
                  <button
                    key={ep.id}
                    onClick={() => setSelectedSuggestedId(ep.id)}
                    className={`group flex items-center gap-3.5 rounded-2xl border p-2.5 text-left transition-all ${
                      isSel
                        ? isWay
                          ? 'border-teal-400/60 bg-teal-400/12'
                          : 'border-[#0F9EA8] bg-[#0F9EA8]/8 shadow-sm'
                        : isWay
                          ? 'border-white/8 bg-white/[0.03] hover:bg-white/[0.07]'
                          : 'border-slate-200/80 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="relative h-18 w-30 shrink-0 overflow-hidden rounded-xl bg-slate-900">
                      <img
                        src={ep.thumbnailUrl}
                        alt={ep.title}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                        <span
                          className={`flex h-8 w-8 items-center justify-center rounded-full ${
                            isSel ? 'bg-amber-400 text-slate-950' : 'bg-black/60 text-white'
                          }`}
                        >
                          <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                        </span>
                      </div>
                      <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {ep.duration}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-xs sm:text-sm font-bold leading-snug">
                        {ep.title}
                      </p>
                      <p className="mt-1 text-[11px] opacity-65 line-clamp-1">{ep.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 4. PROGRAMLAR VİTRİNİ */}
      <section
        className={`py-14 ${
          isWay ? 'bg-[#091B2A] border-y border-white/8' : 'bg-white border-y border-slate-200/80'
        }`}
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span
                className={`text-xs font-extrabold tracking-[0.2em] uppercase ${
                  isWay ? 'text-amber-400' : 'text-amber-500'
                }`}
              >
                {channel.shortName} Kuşağı
              </span>
              <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight">
                Programlarımız
              </h2>
            </div>

            {/* Category filter pills */}
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setActiveCategory('all')}
                className={`rounded-full px-4 py-1.5 text-xs font-bold transition-all ${
                  activeCategory === 'all'
                    ? isWay
                      ? 'bg-teal-400 text-slate-950'
                      : 'bg-[#0F9EA8] text-white'
                    : isWay
                      ? 'bg-white/8 text-slate-300 hover:bg-white/15'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Tümü
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setActiveCategory(cat.id)}
                  className={`rounded-full px-4 py-1.5 text-xs font-bold transition-all ${
                    activeCategory === cat.id
                      ? isWay
                        ? 'bg-teal-400 text-slate-950'
                        : 'bg-[#0F9EA8] text-white'
                      : isWay
                        ? 'bg-white/8 text-slate-300 hover:bg-white/15'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {filteredPrograms.map((prg) => {
              const cat = categories.find((c) => c.id === prg.categoryId);
              const epCount = episodes.filter((e) => e.programId === prg.id).length;
              return (
                <Link
                  key={prg.id}
                  to={`${base}/program/${prg.slug}`}
                  className={`group overflow-hidden rounded-2xl border transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${
                    isWay
                      ? 'border-white/10 bg-[#0D2336] hover:border-teal-400/40'
                      : 'border-slate-200/80 bg-white hover:border-[#0F9EA8]/40'
                  }`}
                >
                  <div className="relative aspect-[16/10] overflow-hidden bg-slate-900">
                    <img
                      src={prg.coverImage}
                      alt={prg.name}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                    {cat && (
                      <span
                        className="absolute left-3 top-3 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow"
                        style={{ backgroundColor: cat.color }}
                      >
                        {cat.name}
                      </span>
                    )}
                    <span className="absolute bottom-2.5 right-3 rounded-md bg-black/70 px-2 py-0.5 text-[10px] font-bold text-white">
                      {epCount} Bölüm
                    </span>
                  </div>
                  <div className="p-4">
                    <h3 className="text-base font-extrabold line-clamp-1 group-hover:text-[#0F9EA8]">
                      {prg.name}
                    </h3>
                    <p className="mt-1 text-xs opacity-70 line-clamp-2 leading-relaxed">
                      {prg.description}
                    </p>
                    {prg.broadcastDay && (
                      <div className="mt-3 flex items-center gap-1.5 text-[11px] font-semibold opacity-75">
                        <Clock className="h-3.5 w-3.5 text-amber-500" />
                        <span>{prg.broadcastDay}</span>
                      </div>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. EN ÇOK İZLENENLER */}
      {activePopular && (
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <div className="mb-6">
            <span
              className={`text-xs font-extrabold tracking-[0.2em] uppercase ${
                isWay ? 'text-teal-400' : 'text-[#0F9EA8]'
              }`}
            >
              İzleyicilerimizin Favorileri
            </span>
            <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight">
              En Çok İzlenenler
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {popular.map((ep) => {
              const prog = programs.find((p) => p.id === ep.programId);
              return (
                <Link
                  key={ep.id}
                  to={prog ? `${base}/program/${prog.slug}?bolum=${ep.id}` : `${base}/programlar`}
                  className={`group overflow-hidden rounded-2xl border transition-all hover:-translate-y-0.5 hover:shadow-lg ${
                    isWay
                      ? 'border-white/10 bg-[#0D2336]'
                      : 'border-slate-200/80 bg-white'
                  }`}
                >
                  <div className="relative aspect-video overflow-hidden bg-slate-900">
                    <img
                      src={ep.thumbnailUrl}
                      alt={ep.title}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/25 opacity-90 group-hover:bg-black/40 transition">
                      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow-xl transition-transform group-hover:scale-110">
                        <Play className="ml-0.5 h-5 w-5 fill-current" />
                      </span>
                    </div>
                    <span className="absolute bottom-2 right-2 rounded bg-black/80 px-2 py-0.5 text-[11px] font-bold text-white">
                      {ep.duration}
                    </span>
                  </div>
                  <div className="p-4">
                    <div className="flex items-center justify-between text-[11px] font-semibold opacity-65">
                      <span>{prog?.name || channel.shortName}</span>
                      <span className="inline-flex items-center gap-1">
                        <Eye className="h-3 w-3" /> {(ep.views || 0).toLocaleString('tr-TR')}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-sm font-extrabold line-clamp-2">{ep.title}</h3>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* 6. NON-INTRUSIVE INLINE SATELLITE & FREQUENCY BANNER (Replaces annoying popup!) */}
      <section
        className={`py-10 ${
          isWay
            ? 'bg-gradient-to-r from-[#0A2236] via-[#0F3147] to-[#0A2236] border-t border-white/10'
            : 'bg-gradient-to-r from-[#0B6D75] via-[#0F9EA8] to-[#0B6D75] text-white'
        }`}
      >
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-4 sm:px-6 md:flex-row">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-md">
              <Tv2 className="h-7 w-7 text-amber-300" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-white">
                {channel.name} Uydu &amp; Platform Frekans Bilgileri
              </h3>
              <p className="text-sm text-white/85">{channel.liveSubtitle}</p>
            </div>
          </div>
          <Link
            to={`${base}/sayfa/kunye`}
            className="rounded-xl bg-white px-5 py-3 text-xs font-extrabold text-slate-950 shadow-md transition hover:bg-amber-300 shrink-0"
          >
            Detaylı Künye &amp; Yayın Bilgileri
          </Link>
        </div>
      </section>
    </div>
  );
};
