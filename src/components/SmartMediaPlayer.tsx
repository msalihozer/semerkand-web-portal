import React, { useEffect, useRef, useState, useCallback } from 'react';
import Hls from 'hls.js';
import {
  Play,
  Pause,
  Volume2,
  Volume1,
  VolumeX,
  Sun,
  Maximize,
  Minimize,
  RotateCcw,
  RotateCw,
  PictureInPicture2,
  Headphones,
  Radio,
  Keyboard,
  X,
  Gauge,
} from 'lucide-react';
import { MediaPlaybackItem } from '../types';
import { useMediaPlayer } from '../context/MediaPlayerContext';

interface SmartMediaPlayerProps {
  media: MediaPlaybackItem;
  autoPlay?: boolean;
  startAt?: number;
  compact?: boolean;
  onMinimizeToBackground?: () => void;
  className?: string;
}

function buildYouTubeEmbedUrl(url: string, autoPlay: boolean): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  const auto = autoPlay ? 1 : 0;
  const originParam =
    typeof window !== 'undefined' && window.location?.origin
      ? `&origin=${encodeURIComponent(window.location.origin)}`
      : '';
  const commonParams = `autoplay=${auto}&rel=0&modestbranding=1&enablejsapi=1&playsinline=1${originParam}`;

  // 1) 24/7 YouTube Channel live_stream embed or /channel/UC.../live
  const channelMatch =
    trimmed.match(/youtube(?:-nocookie)?\.com\/embed\/live_stream\?[^#]*channel=([A-Za-z0-9_-]{10,40})/i) ||
    trimmed.match(/youtube\.com\/channel\/([A-Za-z0-9_-]{10,40})(?:\/live)?/i);
  if (channelMatch) {
    return `https://www.youtube.com/embed/live_stream?channel=${encodeURIComponent(channelMatch[1])}&${commonParams}`;
  }

  // 2) Standard YouTube video / live / embed / short URL
  const videoMatch = trimmed.match(
    /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i
  );
  if (videoMatch) {
    return `https://www.youtube.com/embed/${videoMatch[1]}?${commonParams}`;
  }

  return null;
}

// Highlight-safe brightness calculation: avoids clipping/blowing out white text & logos
function getSafeBrightnessVisuals(brightness: number): {
  filter?: string;
  dimOpacity: number;
} {
  const clamped = Math.max(40, Math.min(120, brightness));
  if (clamped < 100) {
    return {
      filter: undefined,
      dimOpacity: Math.min(0.6, (100 - clamped) / 100),
    };
  }
  if (clamped > 100) {
    const delta = clamped - 100; // 1..20
    const safeBright = Math.round(100 + delta * 0.75); // max 115%
    const safeContrast = Math.round(100 - delta * 0.35); // gentle highlight protection
    return {
      filter: `brightness(${safeBright}%) contrast(${safeContrast}%)`,
      dimOpacity: 0,
    };
  }
  return { filter: undefined, dimOpacity: 0 };
}

function formatTime(sec: number): string {
  if (!isFinite(sec) || sec < 0) return '00:00';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const SmartMediaPlayer: React.FC<SmartMediaPlayerProps> = ({
  media,
  autoPlay = false,
  startAt = 0,
  compact = false,
  onMinimizeToBackground,
  className = '',
}) => {
  const {
    volume,
    muted,
    brightness,
    playbackRate,
    setVolume,
    setMuted,
    setBrightness,
    setPlaybackRate,
    sendToBackground,
    clearBackground,
    setInlineActiveId,
  } = useMediaPlayer();

  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const ytIframeRef = useRef<HTMLIFrameElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const hideControlsTimer = useRef<number | null>(null);
  const hudTimer = useRef<number | null>(null);

  // Latest playback refs for auto-handoff to background player on route leave
  const playbackStateRef = useRef({ isPlaying: false, currentTime: 0, media });
  playbackStateRef.current.media = media;

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [isBuffering, setIsBuffering] = useState(false);

  // Gesture HUD states
  const [hud, setHud] = useState<{
    type: 'brightness' | 'volume' | 'seek-back' | 'seek-fwd' | null;
    value: number;
    label: string;
  }>({ type: null, value: 0, label: '' });

  // Pointer drag state for left=brightness, right=volume
  const dragRef = useRef<{
    active: boolean;
    side: 'left' | 'right';
    startY: number;
    startValue: number;
    moved: boolean;
  }>({ active: false, side: 'left', startY: 0, startValue: 0, moved: false });

  const lastTapRef = useRef<{ time: number; side: 'left' | 'right' }>({ time: 0, side: 'left' });

  const youtubeEmbedUrl = buildYouTubeEmbedUrl(media.url, autoPlay);
  const isYouTube = Boolean(youtubeEmbedUrl);
  const brightnessVisuals = getSafeBrightnessVisuals(brightness);

  const sendYouTubeCommand = useCallback((func: string, args: unknown[] = []) => {
    const win = ytIframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(
      JSON.stringify({ event: 'command', func, args }),
      'https://www.youtube.com'
    );
  }, []);

  // Keep YouTube iframe volume & mute synced with our web controls
  useEffect(() => {
    if (!isYouTube) return;
    sendYouTubeCommand('setVolume', [Math.round(volume * 100)]);
    if (muted || volume === 0) {
      sendYouTubeCommand('mute');
    } else {
      sendYouTubeCommand('unMute');
    }
  }, [isYouTube, volume, muted, sendYouTubeCommand]);

  const handleYouTubeLoad = useCallback(() => {
    const win = ytIframeRef.current?.contentWindow;
    if (!win) return;
    // Register with YouTube IFrame API and apply initial volume/mute state
    win.postMessage(JSON.stringify({ event: 'listening', id: media.id }), 'https://www.youtube.com');
    window.setTimeout(() => {
      sendYouTubeCommand('setVolume', [Math.round(volume * 100)]);
      if (muted || volume === 0) {
        sendYouTubeCommand('mute');
      } else {
        sendYouTubeCommand('unMute');
      }
    }, 350);
  }, [media.id, volume, muted, sendYouTubeCommand]);

  const toggleYouTubeMute = useCallback(() => {
    if (muted || volume === 0) {
      const nextVol = volume === 0 ? 0.85 : volume;
      if (volume === 0) setVolume(nextVol);
      setMuted(false);
      sendYouTubeCommand('setVolume', [Math.round(nextVol * 100)]);
      sendYouTubeCommand('unMute');
    } else {
      setMuted(true);
      sendYouTubeCommand('mute');
    }
  }, [muted, volume, setMuted, setVolume, sendYouTubeCommand]);

  const handleYouTubeVolumeChange = useCallback(
    (nextVol: number) => {
      const clamped = Math.max(0, Math.min(1, nextVol));
      setVolume(clamped);
      if (clamped === 0) {
        setMuted(true);
        sendYouTubeCommand('setVolume', [0]);
        sendYouTubeCommand('mute');
      } else {
        setMuted(false);
        sendYouTubeCommand('setVolume', [Math.round(clamped * 100)]);
        sendYouTubeCommand('unMute');
      }
    },
    [setVolume, setMuted, sendYouTubeCommand]
  );

  const flashHud = useCallback(
    (type: 'brightness' | 'volume' | 'seek-back' | 'seek-fwd', value: number, label: string) => {
      setHud({ type, value, label });
      if (hudTimer.current) window.clearTimeout(hudTimer.current);
      hudTimer.current = window.setTimeout(() => {
        setHud({ type: null, value: 0, label: '' });
      }, 950);
    },
    []
  );

  const revealControls = useCallback(() => {
    setShowControls(true);
    if (hideControlsTimer.current) window.clearTimeout(hideControlsTimer.current);
    hideControlsTimer.current = window.setTimeout(() => {
      if (playbackStateRef.current.isPlaying) {
        setShowControls(false);
        setShowSpeedMenu(false);
      }
    }, 3200);
  }, []);

  // Register inline active & clear duplicate background playback when entering full player
  useEffect(() => {
    if (!compact) {
      setInlineActiveId(media.id);
      clearBackground();
    }
    return () => {
      if (!compact) {
        setInlineActiveId(null);
        // Automatically continue playback in background mini-player if playing when leaving page!
        if (playbackStateRef.current.isPlaying) {
          sendToBackground(
            playbackStateRef.current.media,
            playbackStateRef.current.currentTime,
            true
          );
        }
      }
    };
  }, [media.id, compact, clearBackground, sendToBackground, setInlineActiveId]);

  // Setup HLS / HTML5 video source
  useEffect(() => {
    if (isYouTube) return;
    const video = videoRef.current;
    if (!video || !media.url) return;

    setStreamError(null);
    setIsBuffering(true);

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const isHls = media.url.toLowerCase().includes('.m3u8');

    const tryStart = () => {
      if (startAt > 0 && !media.isLive) {
        try {
          video.currentTime = startAt;
        } catch {
          // ignore
        }
      }
      if (autoPlay) {
        video.play().catch(() => {
          // Autoplay blocked by browser until user clicks
        });
      }
    };

    if (isHls && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: Boolean(media.isLive),
        backBufferLength: 90,
      });
      hlsRef.current = hls;
      hls.loadSource(media.url);
      hls.attachMedia(video);
      let networkRetries = 0;
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        networkRetries = 0;
        setIsBuffering(false);
        tryStart();
      });
      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data.fatal) {
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRetries < 3) {
            networkRetries += 1;
            window.setTimeout(() => {
              if (hlsRef.current === hls) hls.startLoad();
            }, networkRetries * 1500);
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
          } else {
            setStreamError('Canlı yayın akışına şu an ulaşılamıyor. Lütfen kısa bir süre sonra tekrar deneyin.');
            setIsBuffering(false);
          }
        }
      });
    } else if (isHls && video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = media.url;
      video.addEventListener('loadedmetadata', tryStart, { once: true });
    } else {
      video.src = media.url;
      video.addEventListener('loadedmetadata', tryStart, { once: true });
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [media.url, media.isLive, autoPlay, startAt, isYouTube]);

  // Sync volume, mute, playbackRate
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = muted ? 0 : volume;
    v.muted = muted;
  }, [volume, muted]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.playbackRate = playbackRate;
  }, [playbackRate]);

  // Media Session API for background playback & OS/mobile lock-screen controls
  useEffect(() => {
    if (!('mediaSession' in navigator) || isYouTube) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: media.title,
        artist: media.channelId === 'hd' ? 'Semerkand HD' : 'Semerkand Way',
        album: media.subtitle || 'Semerkand Yayın Portalı',
        artwork: media.poster
          ? [{ src: media.poster, sizes: '512x512', type: 'image/jpeg' }]
          : [],
      });
      navigator.mediaSession.setActionHandler('play', () => videoRef.current?.play());
      navigator.mediaSession.setActionHandler('pause', () => videoRef.current?.pause());
      navigator.mediaSession.setActionHandler('seekbackward', () => seekBy(-10));
      navigator.mediaSession.setActionHandler('seekforward', () => seekBy(10));
    } catch {
      // ignore if unsupported
    }
  }, [media, isYouTube]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
    revealControls();
  }, [revealControls]);

  const seekBy = useCallback(
    (deltaSec: number) => {
      const v = videoRef.current;
      if (!v) return;
      const maxT = isFinite(v.duration) && v.duration > 0 ? v.duration : v.currentTime + 600;
      const target = Math.max(0, Math.min(maxT, v.currentTime + deltaSec));
      v.currentTime = target;
      setCurrentTime(target);
      flashHud(
        deltaSec < 0 ? 'seek-back' : 'seek-fwd',
        Math.abs(deltaSec),
        deltaSec < 0 ? `${deltaSec} sn` : `+${deltaSec} sn`
      );
      revealControls();
    },
    [flashHud, revealControls]
  );

  const jumpToLive = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.seekable && v.seekable.length > 0) {
      v.currentTime = v.seekable.end(v.seekable.length - 1) - 1;
    }
    v.play().catch(() => {});
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore
    }
  }, []);

  const toggleNativePiP = useCallback(async () => {
    const v = videoRef.current;
    if (!v) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled && v.requestPictureInPicture) {
        await v.requestPictureInPicture();
      }
    } catch {
      // fallback to in-app background mini player
      triggerBackgroundMode();
    }
  }, []);

  const triggerBackgroundMode = useCallback(() => {
    const v = videoRef.current;
    const t = v ? v.currentTime : currentTime;
    const playingNow = v ? !v.paused : true;
    if (v) v.pause();
    playbackStateRef.current.isPlaying = false;
    sendToBackground(media, t, playingNow || true);
    onMinimizeToBackground?.();
  }, [currentTime, media, onMinimizeToBackground, sendToBackground]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    if (compact || isYouTube) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === ' ' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        seekBy(-10);
      } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'l') {
        e.preventDefault();
        seekBy(10);
      } else if ((e.shiftKey && e.key === 'ArrowUp') || e.key === ']') {
        e.preventDefault();
        const next = Math.min(120, brightness + 5);
        setBrightness(next);
        flashHud('brightness', next, `Işık %${next}`);
      } else if ((e.shiftKey && e.key === 'ArrowDown') || e.key === '[') {
        e.preventDefault();
        const next = Math.max(40, brightness - 5);
        setBrightness(next);
        flashHud('brightness', next, `Işık %${next}`);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const next = Math.min(1, Number((volume + 0.05).toFixed(2)));
        setMuted(false);
        setVolume(next);
        flashHud('volume', Math.round(next * 100), `Ses %${Math.round(next * 100)}`);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        const next = Math.max(0, Number((volume - 0.05).toFixed(2)));
        setVolume(next);
        flashHud('volume', Math.round(next * 100), `Ses %${Math.round(next * 100)}`);
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        setMuted(!muted);
        flashHud('volume', !muted ? 0 : Math.round(volume * 100), !muted ? 'Sessiz' : `Ses %${Math.round(volume * 100)}`);
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key.toLowerCase() === 'p') {
        e.preventDefault();
        triggerBackgroundMode();
      } else if (e.key === '?') {
        e.preventDefault();
        setShowShortcuts((s) => !s);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    compact,
    isYouTube,
    brightness,
    volume,
    muted,
    togglePlay,
    seekBy,
    setBrightness,
    setVolume,
    setMuted,
    flashHud,
    toggleFullscreen,
    triggerBackgroundMode,
  ]);

  // Pointer/Touch Gesture Handlers (Left vertical drag = Brightness, Right vertical drag = Volume)
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const side: 'left' | 'right' = relX < 0.5 ? 'left' : 'right';

    dragRef.current = {
      active: true,
      side,
      startY: e.clientY,
      startValue: side === 'left' ? brightness : muted ? 0 : Math.round(volume * 100),
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    revealControls();
    if (!dragRef.current.active) return;
    const dy = dragRef.current.startY - e.clientY; // Upwards = positive
    if (Math.abs(dy) < 8 && !dragRef.current.moved) return;
    dragRef.current.moved = true;

    const rect = e.currentTarget.getBoundingClientRect();
    const sensitivity = Math.max(150, rect.height * 0.65);
    const deltaPct = (dy / sensitivity) * 100;

    if (dragRef.current.side === 'left') {
      const next = Math.max(40, Math.min(120, Math.round(dragRef.current.startValue + deltaPct)));
      setBrightness(next);
      flashHud('brightness', next, `Işık %${next}`);
    } else {
      const nextPct = Math.max(0, Math.min(100, Math.round(dragRef.current.startValue + deltaPct)));
      setMuted(nextPct === 0);
      setVolume(nextPct / 100);
      flashHud('volume', nextPct, nextPct === 0 ? 'Sessiz' : `Ses %${nextPct}`);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const wasDrag = dragRef.current.moved;
    const side = dragRef.current.side;
    dragRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (wasDrag) return;

    // Double-tap / double-click detection for -10s / +10s seek
    const now = Date.now();
    if (now - lastTapRef.current.time < 300 && lastTapRef.current.side === side) {
      lastTapRef.current.time = 0;
      seekBy(side === 'left' ? -10 : 10);
    } else {
      lastTapRef.current = { time: now, side };
      togglePlay();
    }
  };

  const isWay = media.channelId === 'way';
  const accentBg = isWay ? 'bg-teal-400' : 'bg-amber-400';
  const accentText = isWay ? 'text-teal-300' : 'text-amber-300';

  // YouTube Live / VOD embed with integrated Volume, Mute & Clip-Safe Brightness Bar (HD & Way)
  if (youtubeEmbedUrl) {
    const effectiveMuted = muted || volume === 0;
    const volumePct = effectiveMuted ? 0 : Math.round(volume * 100);
    return (
      <div
        ref={containerRef}
        className={`overflow-hidden rounded-2xl border shadow-2xl ${
          isWay
            ? 'border-white/15 bg-[#071826]'
            : 'border-slate-800 bg-slate-950'
        } ${className}`}
      >
        <div className="relative aspect-video w-full overflow-hidden bg-black">
          <iframe
            ref={ytIframeRef}
            onLoad={handleYouTubeLoad}
            className="h-full w-full transition-[filter] duration-150"
            style={brightnessVisuals.filter ? { filter: brightnessVisuals.filter } : undefined}
            src={youtubeEmbedUrl}
            title={media.title}
            referrerPolicy="strict-origin-when-cross-origin"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
          {/* Smooth dimming veil for brightness < 100% (never clips highlights, clicks pass through) */}
          {brightnessVisuals.dimOpacity > 0 && (
            <div
              className="pointer-events-none absolute inset-0 z-10 bg-black transition-opacity duration-150"
              style={{ opacity: brightnessVisuals.dimOpacity }}
            />
          )}
        </div>

        {/* Dedicated Control Bar Below Video (never covers TV corner logo or YouTube title) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-slate-950/95 px-4 py-2.5 text-xs text-white">
          {/* Volume & Mute Controls */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleYouTubeMute}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                effectiveMuted
                  ? 'bg-rose-600/90 text-white hover:bg-rose-500'
                  : isWay
                    ? 'bg-teal-400/15 text-teal-200 border border-teal-400/35 hover:bg-teal-400/25'
                    : 'bg-amber-400/15 text-amber-200 border border-amber-400/35 hover:bg-amber-400/25'
              }`}
              aria-label={effectiveMuted ? 'Sesi Aç' : 'Sesi Kapat'}
              title={effectiveMuted ? 'Sesi Aç' : 'Sesi Kapat'}
            >
              {effectiveMuted ? (
                <VolumeX className="h-4 w-4 shrink-0" />
              ) : volume < 0.5 ? (
                <Volume1 className="h-4 w-4 shrink-0" />
              ) : (
                <Volume2 className="h-4 w-4 shrink-0" />
              )}
              <span>{effectiveMuted ? 'Sesi Aç' : 'Sesi Kapat'}</span>
            </button>

            <div className="flex items-center gap-2">
              <input
                type="range"
                min={0}
                max={100}
                value={volumePct}
                onChange={(e) => handleYouTubeVolumeChange(Number(e.target.value) / 100)}
                className={`w-24 sm:w-28 cursor-pointer ${
                  isWay ? 'accent-teal-400' : 'accent-amber-400'
                }`}
                aria-label="Ses Seviyesi"
                title="Ses Seviyesi"
              />
              <span className="w-9 text-right font-mono text-[11px] text-slate-300">
                %{volumePct}
              </span>
            </div>
          </div>

          {/* Highlight-Safe Brightness Control */}
          <div className="flex items-center gap-2">
            <Sun className={`h-4 w-4 shrink-0 ${isWay ? 'text-teal-300' : 'text-amber-300'}`} />
            <span className="hidden sm:inline text-[11px] font-semibold text-slate-300">
              Parlaklık
            </span>
            <input
              type="range"
              min={40}
              max={120}
              value={Math.max(40, Math.min(120, brightness))}
              onChange={(e) => setBrightness(Number(e.target.value))}
              className={`w-20 sm:w-24 cursor-pointer ${
                isWay ? 'accent-teal-400' : 'accent-amber-400'
              }`}
              aria-label="Parlaklık"
              title="Parlaklık (Yazı patlamasını önlemek için %40-%120 aralığı)"
            />
            <span className="w-9 text-right font-mono text-[11px] text-slate-300">
              %{Math.max(40, Math.min(120, brightness))}
            </span>
            {brightness !== 100 && (
              <button
                type="button"
                onClick={() => setBrightness(100)}
                className="rounded-lg border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-bold text-slate-200 hover:bg-white/20"
                title="Varsayılan parlaklığa dön (%100)"
              >
                Sıfırla
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Graceful state when stream URL is not configured yet
  if (!media.url || !media.url.trim()) {
    return (
      <div
        ref={containerRef}
        className={`relative aspect-video w-full overflow-hidden rounded-2xl bg-slate-950 text-white shadow-2xl flex flex-col items-center justify-center p-6 text-center ${className}`}
      >
        {media.poster && (
          <img
            src={media.poster}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25 blur-[2px]"
          />
        )}
        <div className="relative z-10 flex flex-col items-center gap-3 max-w-md">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 border border-white/15 backdrop-blur-md">
            <Radio className="h-7 w-7 text-amber-400 animate-pulse" />
          </div>
          <p className="text-base font-extrabold">{media.title}</p>
          <p className="text-xs text-slate-300">
            Canlı yayın bağlantısı hazırlanıyor. Lütfen kısa bir süre sonra tekrar deneyin.
          </p>
        </div>
      </div>
    );
  }

  const progressPct = duration > 0 && isFinite(duration) ? (currentTime / duration) * 100 : 0;

  return (
    <div
      ref={containerRef}
      onMouseMove={revealControls}
      onMouseLeave={() => isPlaying && setShowControls(false)}
      className={`group relative aspect-video w-full overflow-hidden rounded-2xl bg-black text-white shadow-2xl select-none ${className}`}
    >
      {/* VIDEO ELEMENT WITH CLIP-SAFE BRIGHTNESS */}
      <video
        ref={videoRef}
        poster={media.poster}
        playsInline
        crossOrigin="anonymous"
        style={brightnessVisuals.filter ? { filter: brightnessVisuals.filter } : undefined}
        className="h-full w-full object-contain bg-black transition-[filter] duration-75"
        onPlay={() => {
          setIsPlaying(true);
          playbackStateRef.current.isPlaying = true;
          setIsBuffering(false);
        }}
        onPause={() => {
          setIsPlaying(false);
          playbackStateRef.current.isPlaying = false;
        }}
        onWaiting={() => setIsBuffering(true)}
        onPlaying={() => setIsBuffering(false)}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          setCurrentTime(v.currentTime);
          playbackStateRef.current.currentTime = v.currentTime;
          if (v.buffered.length > 0 && isFinite(v.duration) && v.duration > 0) {
            setBuffered((v.buffered.end(v.buffered.length - 1) / v.duration) * 100);
          }
        }}
        onDurationChange={(e) => {
          if (isFinite(e.currentTarget.duration)) {
            setDuration(e.currentTarget.duration);
          }
        }}
        onError={() => {
          setIsBuffering(false);
          setStreamError('Video akışı açılamadı. Lütfen URL adresini kontrol edin.');
        }}
      />

      {/* Smooth dimming veil for brightness < 100% */}
      {brightnessVisuals.dimOpacity > 0 && (
        <div
          className="pointer-events-none absolute inset-0 z-[5] bg-black transition-opacity duration-150"
          style={{ opacity: brightnessVisuals.dimOpacity }}
        />
      )}

      {/* GESTURE INTERACTION OVERLAY (LEFT = BRIGHTNESS, RIGHT = VOLUME, DOUBLE TAP = SEEK) */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          dragRef.current.active = false;
        }}
        className="absolute inset-0 z-10 touch-none cursor-pointer"
        title="Sol tarafı yukarı/aşağı sürükle: Işık • Sağ tarafı yukarı/aşağı sürükle: Ses • Çift tıkla: ±10 sn"
      />

      {/* BUFFERING SPINNER */}
      {isBuffering && !streamError && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/25">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-white/20 border-t-amber-400" />
        </div>
      )}

      {/* STREAM ERROR BANNER */}
      {streamError && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-slate-950/90 p-6 text-center">
          <Radio className="mb-3 h-10 w-10 text-amber-400" />
          <p className="text-sm font-semibold text-white">{streamError}</p>
          <button
            onClick={() => {
              setStreamError(null);
              videoRef.current?.load();
              videoRef.current?.play().catch(() => {});
            }}
            className="mt-4 rounded-lg bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300"
          >
            Tekrar Dene
          </button>
        </div>
      )}

      {/* CENTER PLAY BUTTON WHEN PAUSED */}
      {!isPlaying && !isBuffering && !streamError && (
        <button
          onClick={togglePlay}
          aria-label="Oynat"
          className="absolute left-1/2 top-1/2 z-20 flex h-16 w-16 md:h-20 md:w-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-black/55 text-white backdrop-blur-md shadow-2xl transition-transform hover:scale-110"
        >
          <Play className="ml-1 h-8 w-8 fill-current text-amber-400" />
        </button>
      )}

      {/* GESTURE HUD — BRIGHTNESS (LEFT) */}
      {hud.type === 'brightness' && (
        <div className="pointer-events-none absolute left-6 top-1/2 z-30 flex -translate-y-1/2 flex-col items-center gap-2 rounded-2xl border border-white/20 bg-black/75 px-4 py-4 backdrop-blur-xl shadow-2xl">
          <Sun className="h-6 w-6 text-amber-300" />
          <div className="relative h-28 w-2 overflow-hidden rounded-full bg-white/20">
            <div
              className="absolute bottom-0 inset-x-0 rounded-full bg-amber-400 transition-all duration-75"
              style={{ height: `${Math.min(100, ((hud.value - 30) / 120) * 100)}%` }}
            />
          </div>
          <span className="text-xs font-bold tabular-nums text-amber-200">{hud.label}</span>
        </div>
      )}

      {/* GESTURE HUD — VOLUME (RIGHT) */}
      {hud.type === 'volume' && (
        <div className="pointer-events-none absolute right-6 top-1/2 z-30 flex -translate-y-1/2 flex-col items-center gap-2 rounded-2xl border border-white/20 bg-black/75 px-4 py-4 backdrop-blur-xl shadow-2xl">
          {hud.value === 0 ? (
            <VolumeX className="h-6 w-6 text-rose-400" />
          ) : (
            <Volume2 className="h-6 w-6 text-teal-300" />
          )}
          <div className="relative h-28 w-2 overflow-hidden rounded-full bg-white/20">
            <div
              className="absolute bottom-0 inset-x-0 rounded-full bg-teal-400 transition-all duration-75"
              style={{ height: `${hud.value}%` }}
            />
          </div>
          <span className="text-xs font-bold tabular-nums text-teal-200">{hud.label}</span>
        </div>
      )}

      {/* GESTURE HUD — SEEK RIPPLE */}
      {(hud.type === 'seek-back' || hud.type === 'seek-fwd') && (
        <div
          className={`pointer-events-none absolute top-1/2 z-30 -translate-y-1/2 ${
            hud.type === 'seek-back' ? 'left-[18%]' : 'right-[18%]'
          } flex flex-col items-center justify-center rounded-full bg-black/65 px-5 py-4 backdrop-blur-md animate-seek-ripple`}
        >
          {hud.type === 'seek-back' ? (
            <RotateCcw className="h-7 w-7 text-white" />
          ) : (
            <RotateCw className="h-7 w-7 text-white" />
          )}
          <span className="mt-1 text-xs font-extrabold">{hud.label}</span>
        </div>
      )}

      {/* TOP BAR */}
      <div
        className={`absolute inset-x-0 top-0 z-20 flex items-center justify-between bg-gradient-to-b from-black/80 via-black/35 to-transparent px-4 py-3 transition-opacity duration-300 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {media.isLive && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wider uppercase shadow">
              <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
              CANLI
            </span>
          )}
          <div className="truncate">
            <p className="truncate text-xs md:text-sm font-bold text-white">{media.title}</p>
            {!compact && media.subtitle && (
              <p className="truncate text-[11px] text-white/70">{media.subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {!compact && (
            <>
              <span className="hidden lg:inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/40 px-2.5 py-1 text-[10px] text-white/75 backdrop-blur-md">
                <Sun className="h-3 w-3 text-amber-300" /> Sol sürükle: Işık
                <span className="mx-1 opacity-40">|</span>
                <Volume2 className="h-3 w-3 text-teal-300" /> Sağ sürükle: Ses
              </span>
              <button
                onClick={() => setShowShortcuts((s) => !s)}
                className="rounded-lg bg-black/45 p-1.5 text-white/85 hover:bg-white/20"
                title="Kısayollar (?)"
              >
                <Keyboard className="h-4 w-4" />
              </button>
              <button
                onClick={triggerBackgroundMode}
                className="inline-flex items-center gap-1.5 rounded-lg bg-black/55 border border-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-white/20"
                title="Arka planda mini oynatıcıda devam et (P)"
              >
                <Headphones className="h-3.5 w-3.5 text-amber-300" />
                <span className="hidden sm:inline">Arka Planda Oynat</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* SHORTCUTS HELP OVERLAY */}
      {showShortcuts && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/85 p-5 backdrop-blur-md">
          <div className="relative w-full max-w-md rounded-2xl border border-white/15 bg-slate-900/95 p-5 shadow-2xl">
            <button
              onClick={() => setShowShortcuts(false)}
              className="absolute right-3 top-3 rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
            <h4 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
              <Keyboard className="h-4 w-4 text-amber-400" /> Media Player Hareket &amp; Kısayolları
            </h4>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg bg-white/5 p-2.5">
                <span className="font-bold text-amber-300">Sol Sürükle / [ ]</span>
                <p className="text-slate-300 mt-0.5">Ekran Işığı (Parlaklık)</p>
              </div>
              <div className="rounded-lg bg-white/5 p-2.5">
                <span className="font-bold text-teal-300">Sağ Sürükle / ↑ ↓</span>
                <p className="text-slate-300 mt-0.5">Ses Seviyesi</p>
              </div>
              <div className="rounded-lg bg-white/5 p-2.5">
                <span className="font-bold text-white">← / → veya J / L</span>
                <p className="text-slate-300 mt-0.5">10 sn Geri / İleri Sar</p>
              </div>
              <div className="rounded-lg bg-white/5 p-2.5">
                <span className="font-bold text-white">Çift Tık (Sol/Sağ)</span>
                <p className="text-slate-300 mt-0.5">Hızlı ±10 sn Sar</p>
              </div>
              <div className="rounded-lg bg-white/5 p-2.5">
                <span className="font-bold text-white">Boşluk / K</span>
                <p className="text-slate-300 mt-0.5">Oynat / Duraklat</p>
              </div>
              <div className="rounded-lg bg-white/5 p-2.5">
                <span className="font-bold text-white">P / F / M</span>
                <p className="text-slate-300 mt-0.5">Arka Plan / Tam Ekran / Sessiz</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM CONTROLS BAR */}
      <div
        className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-3.5 pb-3 pt-8 transition-opacity duration-300 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* SCRUB TIMELINE */}
        {!media.isLive ? (
          <div className="mb-2.5 flex items-center gap-2.5">
            <span className="text-[11px] font-medium tabular-nums text-white/85">
              {formatTime(currentTime)}
            </span>
            <div className="relative flex-1 h-1.5 rounded-full bg-white/25 group/bar">
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-white/35"
                style={{ width: `${buffered}%` }}
              />
              <div
                className={`absolute inset-y-0 left-0 rounded-full ${accentBg}`}
                style={{ width: `${progressPct}%` }}
              />
              <input
                type="range"
                min={0}
                max={duration || 100}
                step={0.5}
                value={currentTime}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (videoRef.current) videoRef.current.currentTime = val;
                  setCurrentTime(val);
                }}
                aria-label="Zaman çizelgesi"
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            </div>
            <span className="text-[11px] font-medium tabular-nums text-white/75">
              {formatTime(duration)}
            </span>
          </div>
        ) : (
          <div className="mb-2 flex items-center justify-between text-[11px]">
            <button
              onClick={jumpToLive}
              className="inline-flex items-center gap-1.5 rounded-full bg-red-600/90 px-2.5 py-0.5 font-bold text-white hover:bg-red-500"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
              CANLI YAYIN • CANLIYA DÖN
            </button>
            <span className="text-white/70 tabular-nums">
              Işık %{brightness} • Ses %{muted ? 0 : Math.round(volume * 100)}
            </span>
          </div>
        )}

        {/* ACTION BUTTONS ROW */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              onClick={togglePlay}
              className="rounded-lg p-1.5 text-white hover:bg-white/15"
              title="Oynat / Duraklat (Boşluk)"
            >
              {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 fill-current" />}
            </button>

            <button
              onClick={() => seekBy(-10)}
              className="inline-flex items-center gap-0.5 rounded-lg px-2 py-1.5 text-xs font-bold text-white/90 hover:bg-white/15"
              title="10 saniye geri sar (←)"
            >
              <RotateCcw className="h-4 w-4" />
              <span>10</span>
            </button>

            <button
              onClick={() => seekBy(10)}
              className="inline-flex items-center gap-0.5 rounded-lg px-2 py-1.5 text-xs font-bold text-white/90 hover:bg-white/15"
              title="10 saniye ileri sar (→)"
            >
              <span>10</span>
              <RotateCw className="h-4 w-4" />
            </button>

            {/* VOLUME SLIDER */}
            <div className="flex items-center gap-1.5 ml-1">
              <button
                onClick={() => setMuted(!muted)}
                className="rounded-lg p-1.5 text-white hover:bg-white/15"
                title="Sesi Kapat / Aç (M)"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="h-4 w-4 text-rose-400" />
                ) : volume < 0.5 ? (
                  <Volume1 className="h-4 w-4" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setMuted(v === 0);
                  setVolume(v);
                }}
                aria-label="Ses Seviyesi"
                className="hidden sm:block w-16 md:w-20 accent-teal-400 cursor-pointer"
              />
            </div>

            {/* BRIGHTNESS SLIDER */}
            {!compact && (
              <div className="hidden md:flex items-center gap-1.5 ml-2 border-l border-white/15 pl-2.5">
                <Sun className={`h-4 w-4 ${accentText}`} />
                <input
                  type="range"
                  min={40}
                  max={120}
                  step={5}
                  value={Math.max(40, Math.min(120, brightness))}
                  onChange={(e) => setBrightness(Number(e.target.value))}
                  aria-label="Parlaklık"
                  className="w-16 accent-amber-400 cursor-pointer"
                  title="Parlaklık ([ / ])"
                />
                <span className="text-[10px] font-semibold tabular-nums text-white/75 w-8">
                  %{brightness}
                </span>
              </div>
            )}
          </div>

          {/* RIGHT SIDE TOOLS */}
          <div className="flex items-center gap-1.5 relative">
            {!media.isLive && !compact && (
              <div className="relative">
                <button
                  onClick={() => setShowSpeedMenu((s) => !s)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-white/90 hover:bg-white/15"
                  title="Oynatma Hızı"
                >
                  <Gauge className="h-3.5 w-3.5" />
                  {playbackRate}x
                </button>
                {showSpeedMenu && (
                  <div className="absolute bottom-9 right-0 z-30 flex flex-col rounded-xl border border-white/15 bg-slate-900/95 p-1 shadow-xl">
                    {[0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => (
                      <button
                        key={r}
                        onClick={() => {
                          setPlaybackRate(r);
                          setShowSpeedMenu(false);
                        }}
                        className={`rounded-lg px-3 py-1 text-xs font-semibold text-left ${
                          playbackRate === r
                            ? 'bg-amber-400 text-slate-950'
                            : 'text-white hover:bg-white/10'
                        }`}
                      >
                        {r}x
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button
              onClick={toggleNativePiP}
              className="rounded-lg p-1.5 text-white hover:bg-white/15"
              title="Resim İçinde Resim (PiP)"
            >
              <PictureInPicture2 className="h-4 w-4" />
            </button>

            <button
              onClick={toggleFullscreen}
              className="rounded-lg p-1.5 text-white hover:bg-white/15"
              title="Tam Ekran (F)"
            >
              {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
