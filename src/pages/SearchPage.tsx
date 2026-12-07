import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, Play, Calendar, Tv2 } from 'lucide-react';
import { useChannelData } from '../context/ChannelDataContext';
import { apiFetch } from '../utils/api';
import { Program, Episode, ScheduleEntry } from '../types';

export const SearchPage: React.FC = () => {
  const { channelId, data } = useChannelData();
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get('q') || '';
  const [input, setInput] = useState(q);
  const [results, setResults] = useState<{
    programs: Program[];
    episodes: Episode[];
    schedules: ScheduleEntry[];
  }>({ programs: [], episodes: [], schedules: [] });
  const [loading, setLoading] = useState(false);

  const isWay = channelId === 'way';
  const base = `/${channelId}`;

  useEffect(() => {
    setInput(q);
    if (!q.trim()) {
      setResults({ programs: [], episodes: [], schedules: [] });
      return;
    }
    setLoading(true);
    apiFetch<{ programs: Program[]; episodes: Episode[]; schedules: ScheduleEntry[] }>(
      `/api/channels/${channelId}/search?q=${encodeURIComponent(q.trim())}`
    )
      .then(setResults)
      .finally(() => setLoading(false));
  }, [channelId, q]);

  const total = results.programs.length + results.episodes.length + results.schedules.length;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-extrabold mb-4">
        {data?.channel.shortName} Arama
      </h1>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setSearchParams({ q: input });
        }}
        className="mb-8 flex gap-2"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 opacity-50" />
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Program, bölüm veya yayın akışı ara..."
            className={`w-full rounded-xl border py-3 pl-11 pr-4 text-sm outline-none ${
              isWay
                ? 'border-white/15 bg-[#0B2031] text-white'
                : 'border-slate-200 bg-white text-slate-900'
            }`}
          />
        </div>
        <button
          type="submit"
          className={`rounded-xl px-6 py-3 text-sm font-extrabold text-slate-950 ${
            isWay ? 'bg-teal-400' : 'bg-amber-400'
          }`}
        >
          Ara
        </button>
      </form>

      {loading ? (
        <p className="text-sm opacity-70">Aranıyor...</p>
      ) : q && total === 0 ? (
        <div className="rounded-2xl border border-dashed border-current/20 py-14 text-center opacity-75">
          “{q}” için sonuç bulunamadı.
        </div>
      ) : (
        <div className="space-y-8">
          {results.programs.length > 0 && (
            <section>
              <h2 className="mb-3 flex items-center gap-2 text-lg font-extrabold">
                <Tv2 className="h-5 w-5 text-amber-500" /> Programlar ({results.programs.length})
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {results.programs.map((p) => (
                  <Link
                    key={p.id}
                    to={`${base}/program/${p.slug}`}
                    className={`flex items-center gap-3 rounded-2xl border p-3 ${
                      isWay ? 'border-white/10 bg-[#0B2031]' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <img
                      src={p.coverImage}
                      alt={p.name}
                      className="h-16 w-24 rounded-xl object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="font-bold truncate">{p.name}</p>
                      <p className="text-xs opacity-70 line-clamp-2">{p.description}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {results.episodes.length > 0 && (
            <section>
              <h2 className="mb-3 flex items-center gap-2 text-lg font-extrabold">
                <Play className="h-5 w-5 text-[#0F9EA8]" /> Bölümler ({results.episodes.length})
              </h2>
              <div className="space-y-2.5">
                {results.episodes.map((ep) => {
                  const prog = data?.programs.find((p) => p.id === ep.programId);
                  return (
                    <Link
                      key={ep.id}
                      to={prog ? `${base}/program/${prog.slug}?bolum=${ep.id}` : `${base}/programlar`}
                      className={`flex items-center justify-between gap-4 rounded-2xl border p-4 ${
                        isWay ? 'border-white/10 bg-[#0B2031]' : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div>
                        <p className="font-bold text-sm">{ep.title}</p>
                        <p className="text-xs opacity-70 mt-0.5">{ep.description}</p>
                      </div>
                      <span className="shrink-0 rounded-lg bg-amber-400 px-3 py-1 text-xs font-extrabold text-slate-950">
                        İzle
                      </span>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          {results.schedules.length > 0 && (
            <section>
              <h2 className="mb-3 flex items-center gap-2 text-lg font-extrabold">
                <Calendar className="h-5 w-5 text-teal-400" /> Yayın Akışı ({results.schedules.length})
              </h2>
              <div className="space-y-2">
                {results.schedules.slice(0, 12).map((s) => (
                  <div
                    key={s.id}
                    className={`flex items-center justify-between rounded-xl border p-3 text-sm ${
                      isWay ? 'border-white/10 bg-[#0B2031]' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div>
                      <span className="font-bold">{s.title}</span>
                      {s.subtitle && <span className="ml-2 text-xs opacity-70">{s.subtitle}</span>}
                    </div>
                    <span className="text-xs font-bold opacity-80 shrink-0">
                      {s.dayName} • {s.startTime}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
