import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { X, ExternalLink, Minimize2, Maximize2, Radio } from 'lucide-react';
import { useMediaPlayer } from '../context/MediaPlayerContext';
import { SmartMediaPlayer } from './SmartMediaPlayer';

export const FloatingMiniPlayer: React.FC = () => {
  const { backgroundMedia, backgroundTime, backgroundShouldPlay, clearBackground, inlineActiveId } =
    useMediaPlayer();
  const [collapsed, setCollapsed] = useState(false);

  if (!backgroundMedia) return null;
  // Don't double-play if the exact same media is currently open inline
  if (inlineActiveId === backgroundMedia.id) return null;

  const isWay = backgroundMedia.channelId === 'way';

  return (
    <div
      className={`fixed bottom-4 right-4 z-50 overflow-hidden rounded-2xl border shadow-[0_20px_60px_rgba(0,0,0,0.55)] backdrop-blur-xl transition-all duration-300 ${
        isWay
          ? 'border-teal-400/40 bg-[#0B2235]/95 text-white'
          : 'border-amber-400/45 bg-slate-950/95 text-white'
      } ${collapsed ? 'w-72' : 'w-[340px] sm:w-[400px]'}`}
    >
      {/* Header strip */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${
              isWay ? 'bg-teal-400 text-slate-950' : 'bg-amber-400 text-slate-950'
            }`}
          >
            {backgroundMedia.isLive && <Radio className="h-2.5 w-2.5 animate-pulse" />}
            {isWay ? 'WAY' : 'HD'}
          </span>
          <span className="truncate text-xs font-semibold text-white/95">
            {backgroundMedia.title}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {backgroundMedia.originPath && (
            <Link
              to={backgroundMedia.originPath}
              className="rounded-lg p-1 text-white/75 hover:bg-white/10 hover:text-white"
              title="Tam Sayfaya Dön"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          )}
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="rounded-lg p-1 text-white/75 hover:bg-white/10 hover:text-white"
            title={collapsed ? 'Videoyu Göster' : 'Sadece Ses / Küçült'}
          >
            {collapsed ? <Maximize2 className="h-3.5 w-3.5" /> : <Minimize2 className="h-3.5 w-3.5" />}
          </button>
          <button
            onClick={clearBackground}
            className="rounded-lg p-1 text-white/75 hover:bg-rose-500/20 hover:text-rose-300"
            title="Kapat"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Video container — stays mounted even when collapsed (height=0) so audio plays seamlessly in background! */}
      <div className={collapsed ? 'h-0 overflow-hidden opacity-0' : 'p-2'}>
        <SmartMediaPlayer
          media={backgroundMedia}
          autoPlay={backgroundShouldPlay}
          startAt={backgroundTime}
          compact
          className="rounded-xl"
        />
      </div>

      {collapsed && (
        <div className="flex items-center justify-between px-3 py-2 text-[11px] text-white/75">
          <span>Arka planda ses oynatılıyor...</span>
          <button
            onClick={() => setCollapsed(false)}
            className="font-bold text-amber-300 hover:underline"
          >
            Genişlet
          </button>
        </div>
      )}
    </div>
  );
};
