import React from 'react';
import { Link } from 'react-router-dom';
import { Radio, Calendar, ArrowLeftRight, Sun, Volume2, RotateCw, Headphones } from 'lucide-react';
import { useChannelData } from '../context/ChannelDataContext';
import { SmartMediaPlayer } from '../components/SmartMediaPlayer';
import { getCurrentHHMM, getTodayDayIndex, isSlotNow } from '../utils/api';

export const LivePage: React.FC = () => {
  const { channelId, data } = useChannelData();
  if (!data) return null;

  const { channel, siblingChannel, schedules } = data;
  const isWay = channelId === 'way';
  const base = `/${channelId}`;

  const todayIdx = getTodayDayIndex();
  const nowHHMM = getCurrentHHMM();
  const todaySchedule = schedules.filter((s) => s.dayIndex === todayIdx);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Header Strip */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-red-600/15 px-3 py-1 text-xs font-extrabold text-red-500">
            <Radio className="h-3.5 w-3.5 animate-pulse" />
            <span>{channel.isLiveActive ? 'CANLI YAYIN AKTİF' : 'YAYIN HAZIRLANIYOR'}</span>
          </div>
          <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight">
            {channel.liveTitle}
          </h1>
          <p className="text-sm opacity-75 mt-0.5">{channel.liveSubtitle}</p>
        </div>

        <Link
          to={`/${siblingChannel.id}/canli`}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold transition-all self-start ${
            isWay
              ? 'border-amber-400/40 bg-amber-400/15 text-amber-300 hover:bg-amber-400/25'
              : 'border-slate-300 bg-slate-900 text-teal-300 hover:bg-slate-800'
          }`}
        >
          <ArrowLeftRight className="h-4 w-4" />
          <span>{siblingChannel.shortName} Canlı Yayına Geç</span>
        </Link>
      </div>

      {/* Main Grid: Player + Today's Schedule */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8 space-y-4">
          <SmartMediaPlayer
            media={{
              id: `live-${channelId}`,
              channelId,
              title: channel.liveTitle,
              subtitle: channel.liveSubtitle,
              url: channel.liveStreamUrl,
              poster: channel.livePoster,
              isLive: true,
              originPath: `${base}/canli`,
            }}
            autoPlay
          />

          {/* Player Gesture Guide Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { icon: Sun, title: 'Sol Sürükle', desc: 'Yukarı/aşağı ışık ayarı' },
              { icon: Volume2, title: 'Sağ Sürükle', desc: 'Yukarı/aşağı ses ayarı' },
              { icon: RotateCw, title: 'İleri / Geri Sar', desc: 'Çift tık veya ← → tuşu' },
              { icon: Headphones, title: 'Arka Plan Oynat', desc: 'Gezinirken yayın sürer' },
            ].map((tip) => (
              <div
                key={tip.title}
                className={`rounded-xl border p-3 ${
                  isWay
                    ? 'border-white/10 bg-[#0B2031]'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <tip.icon className={`h-4 w-4 ${isWay ? 'text-teal-300' : 'text-[#0F9EA8]'}`} />
                <p className="mt-1.5 text-xs font-bold">{tip.title}</p>
                <p className="text-[11px] opacity-70">{tip.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Side Panel: Today's Live Schedule */}
        <aside
          className={`lg:col-span-4 rounded-2xl border p-4 flex flex-col max-h-[580px] ${
            isWay ? 'border-white/10 bg-[#0B2031]' : 'border-slate-200 bg-white'
          }`}
        >
          <div className="mb-3 flex items-center justify-between border-b border-current/10 pb-3">
            <div>
              <h2 className="text-sm font-extrabold">Bugünün Yayın Akışı</h2>
              <p className="text-[11px] opacity-65">
                {todaySchedule[0]?.dayName} {todaySchedule[0]?.dateStr && `• ${todaySchedule[0].dateStr}`}
              </p>
            </div>
            <Link
              to={`${base}/yayin-akisi`}
              className={`inline-flex items-center gap-1 text-xs font-bold ${
                isWay ? 'text-teal-300' : 'text-[#0F9EA8]'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>Haftalık</span>
            </Link>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto pr-1">
            {todaySchedule.map((item) => {
              const liveNow = isSlotNow(item.startTime, item.endTime, nowHHMM);
              return (
                <div
                  key={item.id}
                  className={`rounded-xl border p-3 transition-all ${
                    liveNow
                      ? isWay
                        ? 'border-teal-400 bg-teal-400/15'
                        : 'border-[#0F9EA8] bg-[#0F9EA8]/10'
                      : isWay
                        ? 'border-white/6 bg-white/[0.02]'
                        : 'border-slate-100 bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold tabular-nums">
                      {item.startTime} – {item.endTime}
                    </span>
                    {liveNow && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[9px] font-extrabold text-white">
                        <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                        YAYINDA
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs font-bold leading-snug">{item.title}</p>
                  {item.subtitle && (
                    <p className="mt-0.5 text-[11px] opacity-70">{item.subtitle}</p>
                  )}
                </div>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
};
