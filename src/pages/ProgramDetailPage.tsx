import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Play, Clock, Eye, Calendar, User, Search } from 'lucide-react';
import { useChannelData } from '../context/ChannelDataContext';
import { SmartMediaPlayer } from '../components/SmartMediaPlayer';
import { apiFetch } from '../utils/api';

export const ProgramDetailPage: React.FC = () => {
  const { slug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { channelId, data } = useChannelData();
  const [epSearch, setEpSearch] = useState('');

  const isWay = channelId === 'way';
  const base = `/${channelId}`;

  const program = data?.programs.find((p) => p.slug === slug);
  const category = data?.categories.find((c) => c.id === program?.categoryId);
  const programEpisodes = (data?.episodes || [])
    .filter((e) => e.programId === program?.id)
    .sort((a, b) => b.episodeNo - a.episodeNo);

  const requestedEpId = searchParams.get('bolum');
  const activeEpisode =
    programEpisodes.find((e) => e.id === requestedEpId) || programEpisodes[0] || null;

  useEffect(() => {
    if (activeEpisode) {
      apiFetch(`/api/episodes/${activeEpisode.id}/view`, { method: 'POST' }).catch(() => {});
    }
  }, [activeEpisode?.id]);

  if (!data) return null;

  if (!program) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="text-2xl font-extrabold">Program Bulunamadı</h1>
        <p className="mt-2 text-sm opacity-75">Aradığınız program kaldırılmış veya taşınmış olabilir.</p>
        <Link
          to={`${base}/programlar`}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950"
        >
          <ArrowLeft className="h-4 w-4" /> Programlara Dön
        </Link>
      </div>
    );
  }

  const filteredEpisodes = programEpisodes.filter((ep) => {
    if (!epSearch.trim()) return true;
    const q = epSearch.trim().toLocaleLowerCase('tr-TR');
    return (
      ep.title.toLocaleLowerCase('tr-TR').includes(q) ||
      (ep.description || '').toLocaleLowerCase('tr-TR').includes(q) ||
      String(ep.episodeNo).includes(q)
    );
  });

  return (
    <div>
      {/* Program Hero Banner */}
      <section className="relative h-64 sm:h-80 overflow-hidden bg-slate-950">
        <img
          src={program.bannerImage || program.coverImage}
          alt={program.name}
          className="h-full w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/30" />
        <div className="absolute inset-0 mx-auto flex max-w-7xl flex-col justify-end px-4 pb-8 sm:px-6">
          <Link
            to={`${base}/programlar`}
            className="mb-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white backdrop-blur-md hover:bg-white/25"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Tüm Programlar
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            {category && (
              <span
                className="rounded-full px-3 py-0.5 text-[11px] font-extrabold text-white"
                style={{ backgroundColor: category.color }}
              >
                {category.name}
              </span>
            )}
            {program.broadcastDay && (
              <span className="inline-flex items-center gap-1 rounded-full bg-black/50 px-3 py-0.5 text-[11px] font-semibold text-amber-300">
                <Calendar className="h-3 w-3" /> {program.broadcastDay}
              </span>
            )}
          </div>
          <h1 className="mt-2 text-3xl sm:text-5xl font-extrabold text-white">{program.name}</h1>
          {program.slogan && (
            <p className="mt-1 font-serif-accent text-base sm:text-lg italic text-slate-200">
              {program.slogan}
            </p>
          )}
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        {/* Player + Program Info */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8">
            {activeEpisode ? (
              <>
                <SmartMediaPlayer
                  media={{
                    id: activeEpisode.id,
                    channelId,
                    title: `${program.name} • ${activeEpisode.title}`,
                    subtitle: activeEpisode.description,
                    url: activeEpisode.videoUrl,
                    poster: activeEpisode.thumbnailUrl || program.coverImage,
                    isLive: false,
                    originPath: `${base}/program/${program.slug}?bolum=${activeEpisode.id}`,
                  }}
                />
                <div
                  className={`mt-4 rounded-2xl border p-5 ${
                    isWay ? 'border-white/10 bg-[#0B2031]' : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-amber-400/20 px-3 py-1 text-xs font-extrabold text-amber-500">
                      {activeEpisode.episodeNo}. Bölüm
                    </span>
                    <div className="flex items-center gap-4 text-xs opacity-70">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" /> {activeEpisode.duration}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Eye className="h-3.5 w-3.5" /> {(activeEpisode.views || 0).toLocaleString('tr-TR')} izlenme
                      </span>
                      <span>{activeEpisode.publishedAt}</span>
                    </div>
                  </div>
                  <h2 className="mt-3 text-xl font-extrabold">{activeEpisode.title}</h2>
                  <p className="mt-2 text-sm opacity-80 leading-relaxed">
                    {activeEpisode.description}
                  </p>
                </div>
              </>
            ) : (
              <div
                className={`rounded-2xl border p-12 text-center ${
                  isWay ? 'border-white/10 bg-[#0B2031]' : 'border-slate-200 bg-white'
                }`}
              >
                <p className="text-sm font-semibold opacity-75">
                  Bu program için henüz bölüm eklenmemiştir.
                </p>
              </div>
            )}
          </div>

          <aside className="lg:col-span-4 space-y-5">
            <div
              className={`rounded-2xl border p-6 ${
                isWay ? 'border-white/10 bg-[#0B2031]' : 'border-slate-200 bg-white'
              }`}
            >
              <h3 className="text-base font-extrabold">Program Hakkında</h3>
              <p className="mt-3 text-sm opacity-80 leading-relaxed">{program.description}</p>
              {program.presenter && (
                <div className="mt-5 flex items-center gap-2.5 border-t border-current/10 pt-4 text-xs font-semibold">
                  <User className="h-4 w-4 text-amber-500" />
                  <span>Sunucu / Ekip: {program.presenter}</span>
                </div>
              )}
              {program.broadcastDay && (
                <div className="mt-2 flex items-center gap-2.5 text-xs font-semibold">
                  <Clock className="h-4 w-4 text-[#0F9EA8]" />
                  <span>Yayın Saati: {program.broadcastDay}</span>
                </div>
              )}
            </div>
          </aside>
        </div>

        {/* All Episodes Grid */}
        <section className="mt-12">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-2xl font-extrabold">
              Tüm Bölümler <span className="text-base font-semibold opacity-60">({programEpisodes.length})</span>
            </h2>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 opacity-50" />
              <input
                type="text"
                value={epSearch}
                onChange={(e) => setEpSearch(e.target.value)}
                placeholder="Bölüm ara..."
                className={`w-full rounded-xl border py-2 pl-10 pr-4 text-sm outline-none ${
                  isWay
                    ? 'border-white/12 bg-[#0B2031] text-white'
                    : 'border-slate-200 bg-white text-slate-900'
                }`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredEpisodes.map((ep) => {
              const isPlayingThis = activeEpisode?.id === ep.id;
              return (
                <button
                  key={ep.id}
                  onClick={() => {
                    setSearchParams({ bolum: ep.id });
                    window.scrollTo({ top: 240, behavior: 'smooth' });
                  }}
                  className={`group overflow-hidden rounded-2xl border text-left transition-all ${
                    isPlayingThis
                      ? isWay
                        ? 'border-teal-400 bg-teal-400/12 ring-2 ring-teal-400/30'
                        : 'border-[#0F9EA8] bg-[#0F9EA8]/8 ring-2 ring-[#0F9EA8]/25'
                      : isWay
                        ? 'border-white/10 bg-[#0B2031] hover:border-white/25'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="relative aspect-video overflow-hidden bg-slate-900">
                    <img
                      src={ep.thumbnailUrl || program.coverImage}
                      alt={ep.title}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                      <span
                        className={`flex h-11 w-11 items-center justify-center rounded-full shadow-lg ${
                          isPlayingThis ? 'bg-amber-400 text-slate-950' : 'bg-black/65 text-white'
                        }`}
                      >
                        <Play className="ml-0.5 h-5 w-5 fill-current" />
                      </span>
                    </div>
                    <span className="absolute left-2.5 top-2.5 rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-extrabold text-amber-300">
                      Bölüm {ep.episodeNo}
                    </span>
                    <span className="absolute bottom-2 right-2 rounded bg-black/75 px-2 py-0.5 text-[10px] font-bold text-white">
                      {ep.duration}
                    </span>
                  </div>
                  <div className="p-4">
                    <h3 className="text-sm font-extrabold line-clamp-2">{ep.title}</h3>
                    <p className="mt-1 text-xs opacity-70 line-clamp-2">{ep.description}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
