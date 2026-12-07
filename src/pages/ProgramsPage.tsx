import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Clock, Search, PlayCircle } from 'lucide-react';
import { useChannelData } from '../context/ChannelDataContext';

export const ProgramsPage: React.FC = () => {
  const { channelId, data } = useChannelData();
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState('');

  const selectedSlug = searchParams.get('kategori') || 'all';
  const isWay = channelId === 'way';
  const base = `/${channelId}`;

  useEffect(() => {
    setQuery('');
  }, [channelId]);

  if (!data) return null;
  const { channel, categories, programs, episodes } = data;

  const activeCat = categories.find((c) => c.slug === selectedSlug);
  const filtered = programs.filter((p) => {
    if (activeCat && p.categoryId !== activeCat.id) return false;
    if (query.trim()) {
      const q = query.trim().toLocaleLowerCase('tr-TR');
      return (
        p.name.toLocaleLowerCase('tr-TR').includes(q) ||
        (p.description || '').toLocaleLowerCase('tr-TR').includes(q) ||
        (p.presenter || '').toLocaleLowerCase('tr-TR').includes(q)
      );
    }
    return true;
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <span
            className={`text-xs font-extrabold tracking-[0.2em] uppercase ${
              isWay ? 'text-teal-400' : 'text-[#0F9EA8]'
            }`}
          >
            {channel.name} Arşivi
          </span>
          <h1 className="mt-1 text-3xl sm:text-4xl font-extrabold tracking-tight">
            {activeCat ? activeCat.name : 'Tüm Programlar'}
          </h1>
          <p className="mt-1 text-sm opacity-75">
            {activeCat?.description || `${channel.shortName} ekranlarında yayınlanan tüm yapımlar ve bölümler.`}
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 opacity-50" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Program ara..."
            className={`w-full rounded-xl border py-2.5 pl-10 pr-4 text-sm outline-none ${
              isWay
                ? 'border-white/12 bg-[#0B2031] text-white placeholder:text-slate-400 focus:border-teal-400'
                : 'border-slate-200 bg-white text-slate-900 focus:border-[#0F9EA8]'
            }`}
          />
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="mb-8 flex flex-wrap gap-2">
        <button
          onClick={() => setSearchParams({})}
          className={`rounded-full px-4 py-2 text-xs font-bold transition-all ${
            !activeCat
              ? isWay
                ? 'bg-teal-400 text-slate-950'
                : 'bg-[#0F9EA8] text-white'
              : isWay
                ? 'bg-white/8 text-slate-300 hover:bg-white/15'
                : 'bg-white border border-slate-200 text-slate-700 hover:border-[#0F9EA8]'
          }`}
        >
          Tümü ({programs.length})
        </button>
        {categories.map((cat) => {
          const count = programs.filter((p) => p.categoryId === cat.id).length;
          const active = activeCat?.id === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => setSearchParams({ kategori: cat.slug })}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-all ${
                active
                  ? isWay
                    ? 'bg-teal-400 text-slate-950'
                    : 'bg-[#0F9EA8] text-white'
                  : isWay
                    ? 'bg-white/8 text-slate-300 hover:bg-white/15'
                    : 'bg-white border border-slate-200 text-slate-700 hover:border-[#0F9EA8]'
              }`}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: active ? '#fff' : cat.color }}
              />
              <span>
                {cat.name} ({count})
              </span>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-current/20 py-16 text-center opacity-75">
          Seçilen kriterlere uygun program bulunamadı.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((prg) => {
            const cat = categories.find((c) => c.id === prg.categoryId);
            const epCount = episodes.filter((e) => e.programId === prg.id).length;
            return (
              <Link
                key={prg.id}
                to={`${base}/program/${prg.slug}`}
                className={`group overflow-hidden rounded-2xl border transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${
                  isWay
                    ? 'border-white/10 bg-[#0B2031] hover:border-teal-400/50'
                    : 'border-slate-200 bg-white hover:border-[#0F9EA8]/50'
                }`}
              >
                <div className="relative aspect-[16/9] overflow-hidden bg-slate-900">
                  <img
                    src={prg.coverImage}
                    alt={prg.name}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                  {cat && (
                    <span
                      className="absolute left-3 top-3 rounded-full px-3 py-0.5 text-[10px] font-extrabold text-white"
                      style={{ backgroundColor: cat.color }}
                    >
                      {cat.name}
                    </span>
                  )}
                  <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-white">
                    <span className="inline-flex items-center gap-1 text-xs font-bold">
                      <PlayCircle className="h-4 w-4 text-amber-400" />
                      {epCount} Bölüm
                    </span>
                    {prg.broadcastDay && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-black/60 px-2 py-0.5 text-[10px] font-semibold">
                        <Clock className="h-3 w-3 text-amber-300" /> {prg.broadcastDay}
                      </span>
                    )}
                  </div>
                </div>
                <div className="p-5">
                  <h2 className="text-lg font-extrabold group-hover:text-[#0F9EA8]">{prg.name}</h2>
                  {prg.slogan && (
                    <p className="mt-0.5 text-xs font-semibold text-amber-500">{prg.slogan}</p>
                  )}
                  <p className="mt-2 text-xs sm:text-sm opacity-75 line-clamp-2 leading-relaxed">
                    {prg.description}
                  </p>
                  {prg.presenter && (
                    <p className="mt-3 text-[11px] font-semibold opacity-60">
                      Sunucu / Ekip: {prg.presenter}
                    </p>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};
