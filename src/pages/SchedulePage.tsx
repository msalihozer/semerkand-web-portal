import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Clock, Radio, Search, Table2, List } from 'lucide-react';
import { useChannelData } from '../context/ChannelDataContext';
import { getCurrentHHMM, getTodayDayIndex, isSlotNow } from '../utils/api';

const DAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];

export const SchedulePage: React.FC = () => {
  const { channelId, data } = useChannelData();
  const todayIdx = getTodayDayIndex();
  const nowHHMM = getCurrentHHMM();

  const [selectedDay, setSelectedDay] = useState<number>(todayIdx);
  const [viewMode, setViewMode] = useState<'daily' | 'weekly'>('daily');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  if (!data) return null;
  const { channel, schedules } = data;
  const isWay = channelId === 'way';
  const base = `/${channelId}`;

  const uniqueCategories = useMemo(() => {
    const set = new Set<string>();
    schedules.forEach((s) => s.categoryName && set.add(s.categoryName));
    return Array.from(set);
  }, [schedules]);

  const dayDateLabels = useMemo(() => {
    return DAYS.map((day, idx) => {
      const sample = schedules.find((s) => s.dayIndex === idx);
      return { day, idx, dateStr: sample?.dateStr || '' };
    });
  }, [schedules]);

  const filteredDaily = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr-TR');
    return schedules.filter((s) => {
      if (s.dayIndex !== selectedDay) return false;
      if (categoryFilter !== 'all' && s.categoryName !== categoryFilter) return false;
      if (
        q &&
        !s.title.toLocaleLowerCase('tr-TR').includes(q) &&
        !(s.subtitle || '').toLocaleLowerCase('tr-TR').includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [schedules, selectedDay, search, categoryFilter]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      {/* Banner Header */}
      <div
        className={`mb-8 rounded-3xl border p-6 sm:p-8 ${
          isWay
            ? 'border-white/10 bg-gradient-to-r from-[#0B2235] via-[#103048] to-[#0B2235]'
            : 'border-slate-200 bg-gradient-to-r from-[#0B6F78] via-[#0F9EA8] to-[#13B3BE] text-white'
        }`}
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold tracking-widest uppercase">
              <Calendar className="h-3.5 w-3.5 text-amber-300" />
              {channel.scheduleWeekTitle || 'Haftalık Yayın Akışı'}
            </span>
            <h1 className="mt-2 text-2xl sm:text-4xl font-extrabold tracking-tight">
              {channel.name} Yayın Akışı
            </h1>
            <p className="mt-1 text-sm text-white/85">
              Haftalık yayın programını gün gün veya haftalık tablo görünümünde inceleyebilirsiniz.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-xl bg-black/25 p-1 backdrop-blur-md">
              <button
                onClick={() => setViewMode('daily')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                  viewMode === 'daily' ? 'bg-amber-400 text-slate-950' : 'text-white hover:bg-white/10'
                }`}
              >
                <List className="h-4 w-4" />
                <span>Günlük Görünüm</span>
              </button>
              <button
                onClick={() => setViewMode('weekly')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                  viewMode === 'weekly' ? 'bg-amber-400 text-slate-950' : 'text-white hover:bg-white/10'
                }`}
              >
                <Table2 className="h-4 w-4" />
                <span>7 Günlük Tablo</span>
              </button>
            </div>

            <Link
              to={`${base}/canli`}
              className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-lg hover:bg-red-500"
            >
              <Radio className="h-4 w-4 animate-pulse" />
              <span>Canlı İzle</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Filters Row */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 opacity-50" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Program veya konuk ara..."
            className={`w-full rounded-xl border py-2.5 pl-10 pr-4 text-sm outline-none ${
              isWay
                ? 'border-white/12 bg-[#0B2031] text-white placeholder:text-slate-400 focus:border-teal-400'
                : 'border-slate-200 bg-white text-slate-900 focus:border-[#0F9EA8]'
            }`}
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setCategoryFilter('all')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
              categoryFilter === 'all'
                ? isWay
                  ? 'bg-teal-400 text-slate-950'
                  : 'bg-[#0F9EA8] text-white'
                : isWay
                  ? 'bg-white/8 text-slate-300'
                  : 'bg-slate-200/70 text-slate-700'
            }`}
          >
            Tüm Kuşaklar
          </button>
          {uniqueCategories.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                categoryFilter === cat
                  ? isWay
                    ? 'bg-teal-400 text-slate-950'
                    : 'bg-[#0F9EA8] text-white'
                  : isWay
                    ? 'bg-white/8 text-slate-300'
                    : 'bg-slate-200/70 text-slate-700'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* DAILY TIMELINE VIEW */}
      {viewMode === 'daily' ? (
        <>
          {/* 7-Day Tabs */}
          <div className="mb-6 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            {dayDateLabels.map((d) => {
              const isSelected = d.idx === selectedDay;
              const isToday = d.idx === todayIdx;
              return (
                <button
                  key={d.day}
                  onClick={() => setSelectedDay(d.idx)}
                  className={`relative rounded-2xl border px-3 py-3 text-center transition-all ${
                    isSelected
                      ? isWay
                        ? 'border-teal-400 bg-teal-400 text-slate-950 shadow-lg'
                        : 'border-[#0F9EA8] bg-[#0F9EA8] text-white shadow-lg'
                      : isWay
                        ? 'border-white/10 bg-[#0B2031] text-slate-200 hover:border-teal-400/50'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-[#0F9EA8]'
                  }`}
                >
                  {isToday && (
                    <span
                      className={`absolute right-2 top-1.5 h-2 w-2 rounded-full ${
                        isSelected ? 'bg-red-600' : 'bg-amber-400'
                      }`}
                      title="Bugün"
                    />
                  )}
                  <span className="block text-xs font-extrabold">{d.day}</span>
                  {d.dateStr && (
                    <span className="mt-0.5 block text-[10px] opacity-75">{d.dateStr}</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Schedule Cards */}
          {filteredDaily.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-current/20 py-14 text-center opacity-70">
              Bu gün ve filtre için yayın akışı kaydı bulunamadı.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredDaily.map((slot) => {
                const liveNow =
                  selectedDay === todayIdx && isSlotNow(slot.startTime, slot.endTime, nowHHMM);
                return (
                  <div
                    key={slot.id}
                    className={`flex flex-col sm:flex-row sm:items-center gap-4 rounded-2xl border p-4 transition-all ${
                      liveNow
                        ? isWay
                          ? 'border-teal-400 bg-teal-400/12 shadow-lg'
                          : 'border-[#0F9EA8] bg-[#0F9EA8]/8 shadow-md'
                        : isWay
                          ? 'border-white/8 bg-[#0B2031] hover:border-white/20'
                          : 'border-slate-200/80 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-3 sm:w-40 shrink-0">
                      <span
                        className="h-10 w-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: slot.color || '#0F9EA8' }}
                      />
                      <div>
                        <div className="flex items-center gap-1.5 text-lg font-extrabold tabular-nums">
                          <Clock className="h-4 w-4 opacity-50" />
                          <span>{slot.startTime}</span>
                        </div>
                        <span className="text-[11px] opacity-60 tabular-nums">
                          Bitiş: {slot.endTime}
                        </span>
                      </div>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-extrabold">{slot.title}</h3>
                        {liveNow && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                            <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                            ŞU AN YAYINDA
                          </span>
                        )}
                      </div>
                      {slot.subtitle && (
                        <p className="mt-1 text-xs sm:text-sm opacity-75">{slot.subtitle}</p>
                      )}
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <span
                        className="rounded-full px-3 py-1 text-[11px] font-bold text-white"
                        style={{ backgroundColor: slot.color || '#0F9EA8' }}
                      >
                        {slot.categoryName}
                      </span>
                      {liveNow && (
                        <Link
                          to={`${base}/canli`}
                          className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
                        >
                          İzle
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* 7-DAY EXCEL GRID VIEW */
        <div className="overflow-x-auto rounded-2xl border border-current/15 shadow-lg">
          <div className="grid min-w-[1100px] grid-cols-7 divide-x divide-current/10">
            {dayDateLabels.map((d) => {
              const q = search.trim().toLocaleLowerCase('tr-TR');
              const items = schedules.filter((s) => {
                if (s.dayIndex !== d.idx) return false;
                if (categoryFilter !== 'all' && s.categoryName !== categoryFilter) return false;
                if (
                  q &&
                  !s.title.toLocaleLowerCase('tr-TR').includes(q) &&
                  !(s.subtitle || '').toLocaleLowerCase('tr-TR').includes(q)
                ) {
                  return false;
                }
                return true;
              });
              const isToday = d.idx === todayIdx;

              return (
                <div key={d.day} className={isWay ? 'bg-[#0A1D2D]' : 'bg-white'}>
                  <div
                    className={`sticky top-0 border-b border-current/10 p-3 text-center ${
                      isToday
                        ? isWay
                          ? 'bg-teal-400 text-slate-950'
                          : 'bg-[#0F9EA8] text-white'
                        : isWay
                          ? 'bg-[#0E263A]'
                          : 'bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-extrabold uppercase">{d.day}</div>
                    <div className="text-[10px] opacity-80">{d.dateStr}</div>
                  </div>
                  <div className="divide-y divide-current/8 p-2 space-y-1.5">
                    {items.map((slot) => (
                      <div
                        key={slot.id}
                        className={`rounded-xl border-l-4 p-2 text-xs ${
                          isWay ? 'bg-white/[0.04]' : 'bg-slate-50'
                        }`}
                        style={{ borderLeftColor: slot.color || '#0F9EA8' }}
                      >
                        <div className="font-extrabold tabular-nums text-[11px] opacity-80">
                          {slot.startTime} – {slot.endTime}
                        </div>
                        <div className="mt-0.5 font-bold leading-snug">{slot.title}</div>
                        {slot.subtitle && (
                          <div className="mt-0.5 text-[10px] opacity-65 leading-tight">
                            {slot.subtitle}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
