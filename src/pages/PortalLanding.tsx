import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Play, Radio, ArrowRight, Globe, Tv2, Sparkles } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { PortalLandingConfig } from '../types';
import { BrandLogo } from '../components/BrandLogo';

const FALLBACK_CONFIG: PortalLandingConfig = {
  portalBadgeText: 'SEMERKAND YAYIN PORTALI',
  centerLogoUrl: '/assets/brand/semerkand-hd-animated.webp',
  showAdminButton: false,
  hd: {
    topBadge: '7/24 CANLI HD YAYIN',
    eyebrow: 'ULUSAL TELEVİZYON',
    titleMain: 'SEMERKAND',
    titleAccent: 'HD',
    tagline: 'Kalbe doğru, kalpten "doğru"',
    description:
      'Kültür, medeniyet, aile ve maneviyat eksenli programlar, haftalık yayın akışı ve 7/24 yüksek çözünürlüklü yayın.',
    enterButtonText: 'Semerkand HD’ye Gir',
    liveButtonText: 'Canlı İzle',
    tags: ['Türksat 5B • 11425 V', 'TV+ 209 • Tivibu 67'],
    logoUrl: '/assets/brand/semerkand-hd-animated.webp',
    watermarkLogoUrl: '/assets/brand/logo.png',
    watermarkOpacity: 11,
    backgroundImageUrl: '',
    backgroundOverlayOpacity: 72,
    gradientFrom: '#06343D',
    gradientTo: '#13A6B3',
  },
  way: {
    topBadge: 'AVRUPA & ULUSLARARASI YAYIN',
    eyebrow: 'AVRUPA TELEVİZYONU',
    titleMain: 'SEMERKAND',
    titleAccent: 'WAY',
    tagline: 'Gönüller Arası Uluslararası Yayın Köprüsü',
    description:
      'Avrupa ve dünya izleyicileri için çok dilli sohbetler, özel belgeseller ve kültür yayınları.',
    enterButtonText: 'Semerkand Way’e Gir',
    liveButtonText: 'Canlı İzle',
    tags: ['Türkçe', 'Deutsch', 'العربية', 'Bosanski', 'Русский'],
    logoUrl: '/assets/brand/semerkand-way-animated.webp',
    watermarkLogoUrl: '/assets/brand/semerkand-way-animated.webp',
    watermarkOpacity: 10,
    backgroundImageUrl: '',
    backgroundOverlayOpacity: 78,
    gradientFrom: '#050E17',
    gradientTo: '#11374F',
  },
};

export const PortalLanding: React.FC = () => {
  const [hovered, setHovered] = useState<'none' | 'hd' | 'way'>('none');
  const [config, setConfig] = useState<PortalLandingConfig>(FALLBACK_CONFIG);

  useEffect(() => {
    apiFetch<{ portalLanding?: PortalLandingConfig }>('/api/portal')
      .then((data) => {
        if (data.portalLanding) setConfig(data.portalLanding);
      })
      .catch(() => {});
  }, []);

  const hd = config.hd;
  const way = config.way;

  const hdMedallionLogo = hd.logoUrl || config.centerLogoUrl || '/assets/brand/semerkand-hd-animated.webp';
  const wayMedallionLogo = way.logoUrl || '/assets/brand/semerkand-way-animated.webp';

  const curtainTransition = '780ms cubic-bezier(0.22, 1, 0.36, 1)';

  // Diagonal split opens smoothly like a stage curtain toward the hovered channel
  const leftClip =
    hovered === 'hd'
      ? 'polygon(0 0, 70% 0, 58% 100%, 0 100%)'
      : hovered === 'way'
        ? 'polygon(0 0, 42% 0, 30% 100%, 0 100%)'
        : 'polygon(0 0, 56% 0, 44% 100%, 0 100%)';

  const rightClip =
    hovered === 'way'
      ? 'polygon(42% 0, 100% 0, 100% 100%, 30% 100%)'
      : hovered === 'hd'
        ? 'polygon(70% 0, 100% 0, 100% 100%, 58% 100%)'
        : 'polygon(56% 0, 100% 0, 100% 100%, 44% 100%)';

  // Exact horizontal shift (in % of viewport width) matching the clip-path delta (+14% / -14%)
  const seamShiftPct = hovered === 'hd' ? 14 : hovered === 'way' ? -14 : 0;

  const hdGradient = `linear-gradient(135deg, ${hd.gradientFrom || '#06343D'} 0%, ${hd.gradientTo || '#13A6B3'} 100%)`;
  const wayGradient = `linear-gradient(225deg, ${way.gradientFrom || '#050E17'} 0%, ${way.gradientTo || '#11374F'} 100%)`;

  const hdBaseOverlay = Math.max(0, Math.min(1, (hd.backgroundOverlayOpacity ?? 72) / 100));
  const hdActiveOverlay =
    hovered === 'hd'
      ? Math.max(0.22, hdBaseOverlay * 0.52)
      : hovered === 'way'
        ? Math.min(0.92, hdBaseOverlay + 0.14)
        : hdBaseOverlay;

  const wayBaseOverlay = Math.max(0, Math.min(1, (way.backgroundOverlayOpacity ?? 78) / 100));
  const wayActiveOverlay =
    hovered === 'way'
      ? Math.max(0.25, wayBaseOverlay * 0.52)
      : hovered === 'hd'
        ? Math.min(0.94, wayBaseOverlay + 0.14)
        : wayBaseOverlay;

  const hdBaseWatermark = (hd.watermarkOpacity ?? 12) / 100;
  const hdActiveWatermark =
    hovered === 'hd'
      ? Math.min(0.32, Math.max(0.22, hdBaseWatermark * 2.15))
      : hovered === 'way'
        ? hdBaseWatermark * 0.45
        : hdBaseWatermark;

  const wayBaseWatermark = (way.watermarkOpacity ?? 10) / 100;
  const wayActiveWatermark =
    hovered === 'way'
      ? Math.min(0.3, Math.max(0.2, wayBaseWatermark * 2.2))
      : hovered === 'hd'
        ? wayBaseWatermark * 0.45
        : wayBaseWatermark;

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#06131C] text-white select-none">
      {/* Top Floating Portal Navigation */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-40 flex items-center justify-between px-5 py-4 md:px-10 md:py-6">
        <div className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-white/15 bg-black/35 px-4 py-2 backdrop-blur-xl shadow-lg">
          <span className="inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399] animate-pulse" />
          <span className="text-xs font-bold tracking-[0.22em] text-white/90 uppercase">
            {config.portalBadgeText}
          </span>
        </div>
      </header>

      {/* DESKTOP DIAGONAL SPLIT (md+) */}
      <div className="relative hidden md:block h-screen w-full">
        {/* LEFT PANEL — SEMERKAND HD */}
        <section
          onMouseEnter={() => setHovered('hd')}
          onMouseLeave={() => setHovered('none')}
          style={{
            clipPath: leftClip,
            backgroundImage: hdGradient,
            transition: `clip-path ${curtainTransition}`,
          }}
          className="absolute inset-0 z-10 flex items-center justify-start overflow-hidden"
        >
          {/* Optional Custom Background Image — sharpens & brightens when curtain opens */}
          {hd.backgroundImageUrl && (
            <>
              <img
                src={hd.backgroundImageUrl}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
                style={{
                  transition: `transform ${curtainTransition}, filter ${curtainTransition}`,
                  transform:
                    hovered === 'hd'
                      ? 'scale(1.03)'
                      : hovered === 'way'
                        ? 'scale(1.08)'
                        : 'scale(1.01)',
                  filter:
                    hovered === 'hd'
                      ? 'blur(0px) brightness(1.08) contrast(1.04) saturate(1.14)'
                      : hovered === 'way'
                        ? 'blur(5.5px) brightness(0.58) saturate(0.7)'
                        : 'blur(2.5px) brightness(0.84) saturate(0.92)',
                }}
              />
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  backgroundImage: hdGradient,
                  opacity: hdActiveOverlay,
                  transition: `opacity ${curtainTransition}`,
                }}
              />
            </>
          )}

          {/* Ambient radial glow */}
          <div
            className="pointer-events-none absolute -left-24 -top-24 h-[520px] w-[520px] rounded-full bg-amber-400/20 blur-[120px]"
            style={{
              transition: `opacity ${curtainTransition}, transform ${curtainTransition}`,
              opacity: hovered === 'hd' ? 1 : hovered === 'way' ? 0.35 : 0.75,
              transform: hovered === 'hd' ? 'scale(1.12)' : 'scale(0.95)',
            }}
          />
          <div
            className="pointer-events-none absolute bottom-0 left-1/4 h-[380px] w-[380px] rounded-full bg-cyan-300/20 blur-[100px]"
            style={{
              transition: `opacity ${curtainTransition}, transform ${curtainTransition}`,
              opacity: hovered === 'hd' ? 1 : hovered === 'way' ? 0.35 : 0.75,
              transform: hovered === 'hd' ? 'scale(1.1)' : 'scale(0.95)',
            }}
          />

          {/* Animated Large Background Logo Watermark — clarifies when HD side opens */}
          {hd.watermarkLogoUrl && (hd.watermarkOpacity ?? 12) > 0 && (
            <div
              className="pointer-events-none absolute left-[8%] top-[12%]"
              style={{
                transition: `opacity ${curtainTransition}, filter ${curtainTransition}, transform ${curtainTransition}`,
                opacity: hdActiveWatermark,
                filter:
                  hovered === 'hd'
                    ? 'blur(0px) brightness(1.16) drop-shadow(0 0 38px rgba(251,191,36,0.28))'
                    : hovered === 'way'
                      ? 'blur(6px) brightness(0.7)'
                      : 'blur(2.5px)',
                transform:
                  hovered === 'hd'
                    ? 'scale(1.07) translateX(14px)'
                    : hovered === 'way'
                      ? 'scale(0.95) translateX(-10px)'
                      : 'scale(1)',
              }}
            >
              <img
                src={hd.watermarkLogoUrl}
                alt=""
                aria-hidden="true"
                className="h-[78vh] w-auto animate-float-slow"
              />
            </div>
          )}

          {/* Decorative diagonal grid lines */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              opacity: hovered === 'hd' ? 0.08 : 0.04,
              transition: `opacity ${curtainTransition}`,
              backgroundImage:
                'repeating-linear-gradient(-45deg, #ffffff 0, #ffffff 1px, transparent 1px, transparent 36px)',
            }}
          />

          {/* Subtle Sheer Curtain Veil — parts smoothly on hover to reveal sharp background */}
          <div
            className="pointer-events-none absolute inset-0 z-[15]"
            style={{
              backgroundImage:
                'linear-gradient(108deg, rgba(4, 24, 30, 0.44) 0%, rgba(6, 36, 46, 0.24) 55%, rgba(251, 191, 36, 0.1) 100%)',
              transition: `opacity ${curtainTransition}, transform ${curtainTransition}, backdrop-filter ${curtainTransition}`,
              opacity: hovered === 'hd' ? 0 : hovered === 'way' ? 0.92 : 0.48,
              transform:
                hovered === 'hd'
                  ? 'translateX(10%)'
                  : hovered === 'way'
                    ? 'translateX(-3%)'
                    : 'translateX(0%)',
              backdropFilter:
                hovered === 'hd'
                  ? 'blur(0px)'
                  : hovered === 'way'
                    ? 'blur(3.5px)'
                    : 'blur(1.2px)',
            }}
          />

          {/* Content Container */}
          <div
            className="relative z-20 flex flex-col items-start px-12 lg:px-20 max-w-xl"
            style={{
              transition: `transform ${curtainTransition}, opacity 520ms ease`,
              transform:
                hovered === 'hd'
                  ? 'translateX(18px) scale(1.01)'
                  : hovered === 'way'
                    ? 'translateX(-22px) scale(0.94)'
                    : 'none',
              opacity: hovered === 'way' ? 0.58 : 1,
            }}
          >
            {hd.topBadge && (
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/25 bg-black/25 px-3.5 py-1.5 backdrop-blur-md">
                <Radio className="h-3.5 w-3.5 text-red-400 animate-pulse" />
                <span className="text-[11px] font-bold tracking-[0.18em] text-white uppercase">
                  {hd.topBadge}
                </span>
              </div>
            )}

            <div className="mb-6 flex items-center gap-5">
              {hd.logoUrl && (
                <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/12 p-2.5 backdrop-blur-lg shadow-2xl">
                  <BrandLogo
                    src={hd.logoUrl}
                    alt={`${hd.titleMain} ${hd.titleAccent}`}
                    className="h-full w-auto object-contain drop-shadow-[0_6px_18px_rgba(0,0,0,0.4)]"
                  />
                </div>
              )}
              <div>
                {hd.eyebrow && (
                  <span className="text-xs font-bold tracking-[0.25em] text-amber-300 uppercase">
                    {hd.eyebrow}
                  </span>
                )}
                <h1 className="text-4xl lg:text-5xl font-extrabold tracking-tight text-white drop-shadow-sm">
                  {hd.titleMain} <span className="text-amber-300">{hd.titleAccent}</span>
                </h1>
              </div>
            </div>

            {hd.tagline && (
              <p className="mb-3 font-serif-accent text-xl italic text-cyan-50/95">{hd.tagline}</p>
            )}
            {hd.description && (
              <p className="mb-8 max-w-md text-sm leading-relaxed text-cyan-50/85">
                {hd.description}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3.5">
              <Link
                to="/hd"
                className="group inline-flex items-center gap-2.5 rounded-xl bg-amber-400 px-6 py-3.5 text-sm font-extrabold text-slate-950 shadow-[0_12px_30px_rgba(245,158,11,0.35)] transition-all hover:bg-amber-300 hover:-translate-y-0.5"
              >
                <Tv2 className="h-4 w-4" />
                <span>{hd.enterButtonText || 'Semerkand HD’ye Gir'}</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Link>

              <Link
                to="/hd/canli"
                className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-3.5 text-sm font-bold text-white backdrop-blur-md transition-all hover:bg-white/20 hover:border-white/50"
              >
                <Play className="h-4 w-4 fill-current text-amber-300" />
                <span>{hd.liveButtonText || 'Canlı İzle'}</span>
              </Link>
            </div>

            {hd.tags && hd.tags.length > 0 && (
              <div className="mt-8 flex flex-wrap items-center gap-2.5 text-xs font-medium text-cyan-100/85">
                {hd.tags.map((tag, i) => (
                  <span key={i} className="rounded-lg bg-black/25 px-3 py-1.5 backdrop-blur-sm">
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* RIGHT PANEL — SEMERKAND WAY */}
        <section
          onMouseEnter={() => setHovered('way')}
          onMouseLeave={() => setHovered('none')}
          style={{
            clipPath: rightClip,
            backgroundImage: wayGradient,
            transition: `clip-path ${curtainTransition}`,
          }}
          className="absolute inset-0 z-10 flex items-center justify-end overflow-hidden"
        >
          {/* Optional Custom Background Image — sharpens & brightens when curtain opens */}
          {way.backgroundImageUrl && (
            <>
              <img
                src={way.backgroundImageUrl}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
                style={{
                  transition: `transform ${curtainTransition}, filter ${curtainTransition}`,
                  transform:
                    hovered === 'way'
                      ? 'scale(1.03)'
                      : hovered === 'hd'
                        ? 'scale(1.08)'
                        : 'scale(1.01)',
                  filter:
                    hovered === 'way'
                      ? 'blur(0px) brightness(1.08) contrast(1.04) saturate(1.14)'
                      : hovered === 'hd'
                        ? 'blur(5.5px) brightness(0.58) saturate(0.7)'
                        : 'blur(2.5px) brightness(0.84) saturate(0.92)',
                }}
              />
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  backgroundImage: wayGradient,
                  opacity: wayActiveOverlay,
                  transition: `opacity ${curtainTransition}`,
                }}
              />
            </>
          )}

          {/* Ambient radial glow */}
          <div
            className="pointer-events-none absolute -right-24 -top-24 h-[520px] w-[520px] rounded-full bg-teal-400/20 blur-[130px]"
            style={{
              transition: `opacity ${curtainTransition}, transform ${curtainTransition}`,
              opacity: hovered === 'way' ? 1 : hovered === 'hd' ? 0.35 : 0.75,
              transform: hovered === 'way' ? 'scale(1.14)' : 'scale(0.95)',
            }}
          />
          <div
            className="pointer-events-none absolute bottom-0 right-1/4 h-[400px] w-[400px] rounded-full bg-amber-500/15 blur-[110px]"
            style={{
              transition: `opacity ${curtainTransition}, transform ${curtainTransition}`,
              opacity: hovered === 'way' ? 1 : hovered === 'hd' ? 0.35 : 0.75,
              transform: hovered === 'way' ? 'scale(1.1)' : 'scale(0.95)',
            }}
          />

          {/* Animated Large Background Watermark Logo — clarifies when Way side opens */}
          {way.watermarkLogoUrl && (way.watermarkOpacity ?? 9) > 0 && (
            <div
              className="pointer-events-none absolute right-[8%] top-[14%]"
              style={{
                transition: `opacity ${curtainTransition}, filter ${curtainTransition}, transform ${curtainTransition}`,
                opacity: wayActiveWatermark,
                filter:
                  hovered === 'way'
                    ? 'blur(0px) brightness(1.16) drop-shadow(0 0 38px rgba(45,212,191,0.3))'
                    : hovered === 'hd'
                      ? 'blur(6px) brightness(0.68)'
                      : 'blur(2.5px)',
                transform:
                  hovered === 'way'
                    ? 'scale(1.07) translateX(-14px)'
                    : hovered === 'hd'
                      ? 'scale(0.95) translateX(10px)'
                      : 'scale(1)',
              }}
            >
              <img
                src={way.watermarkLogoUrl}
                alt=""
                aria-hidden="true"
                className="h-[72vh] w-auto animate-float-reverse"
              />
            </div>
          )}

          {/* Subtle Sheer Curtain Veil — parts smoothly on hover to reveal sharp background */}
          <div
            className="pointer-events-none absolute inset-0 z-[15]"
            style={{
              backgroundImage:
                'linear-gradient(252deg, rgba(4, 12, 22, 0.48) 0%, rgba(8, 28, 44, 0.26) 55%, rgba(45, 212, 191, 0.1) 100%)',
              transition: `opacity ${curtainTransition}, transform ${curtainTransition}, backdrop-filter ${curtainTransition}`,
              opacity: hovered === 'way' ? 0 : hovered === 'hd' ? 0.92 : 0.48,
              transform:
                hovered === 'way'
                  ? 'translateX(-10%)'
                  : hovered === 'hd'
                    ? 'translateX(3%)'
                    : 'translateX(0%)',
              backdropFilter:
                hovered === 'way'
                  ? 'blur(0px)'
                  : hovered === 'hd'
                    ? 'blur(3.5px)'
                    : 'blur(1.2px)',
            }}
          />

          {/* Content Container */}
          <div
            className="relative z-20 flex flex-col items-end text-right px-12 lg:px-20 max-w-xl"
            style={{
              transition: `transform ${curtainTransition}, opacity 520ms ease`,
              transform:
                hovered === 'way'
                  ? 'translateX(-18px) scale(1.01)'
                  : hovered === 'hd'
                    ? 'translateX(22px) scale(0.94)'
                    : 'none',
              opacity: hovered === 'hd' ? 0.58 : 1,
            }}
          >
            {way.topBadge && (
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-500/15 px-3.5 py-1.5 backdrop-blur-md">
                <Globe className="h-3.5 w-3.5 text-teal-300" />
                <span className="text-[11px] font-bold tracking-[0.18em] text-teal-200 uppercase">
                  {way.topBadge}
                </span>
              </div>
            )}

            <div className="mb-6 flex flex-row-reverse items-center gap-5">
              {way.logoUrl && (
                <div className="flex h-24 min-w-24 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/10 px-3 py-2.5 backdrop-blur-lg shadow-2xl">
                  <BrandLogo
                    src={way.logoUrl}
                    alt={`${way.titleMain} ${way.titleAccent}`}
                    className="h-full w-auto max-w-[260px] object-contain drop-shadow-[0_6px_18px_rgba(0,0,0,0.4)]"
                  />
                </div>
              )}
              <div className="text-right">
                {way.eyebrow && (
                  <span className="block text-xs font-bold tracking-[0.25em] text-teal-300 uppercase mb-1">
                    {way.eyebrow}
                  </span>
                )}
                <h1 className="text-4xl lg:text-5xl font-extrabold tracking-tight text-white">
                  {way.titleMain} <span className="text-teal-300">{way.titleAccent}</span>
                </h1>
              </div>
            </div>

            {way.tagline && (
              <p className="mb-3 font-serif-accent text-xl italic text-amber-200/95">
                {way.tagline}
              </p>
            )}
            {way.description && (
              <p className="mb-6 max-w-md text-sm leading-relaxed text-slate-200/90">
                {way.description}
              </p>
            )}

            {way.tags && way.tags.length > 0 && (
              <div className="mb-8 flex flex-wrap justify-end gap-2">
                {way.tags.map((tag, i) => (
                  <span
                    key={i}
                    className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold text-slate-100 backdrop-blur-sm"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}

            <div className="flex flex-wrap justify-end items-center gap-3.5">
              <Link
                to="/way/canli"
                className="inline-flex items-center gap-2 rounded-xl border border-teal-400/35 bg-teal-500/15 px-5 py-3.5 text-sm font-bold text-teal-100 backdrop-blur-md transition-all hover:bg-teal-500/25 hover:border-teal-300/60"
              >
                <Play className="h-4 w-4 fill-current text-teal-300" />
                <span>{way.liveButtonText || 'Canlı İzle'}</span>
              </Link>

              <Link
                to="/way"
                className="group inline-flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-teal-400 to-cyan-400 px-6 py-3.5 text-sm font-extrabold text-slate-950 shadow-[0_12px_30px_rgba(20,184,166,0.35)] transition-all hover:brightness-110 hover:-translate-y-0.5"
              >
                <span>{way.enterButtonText || 'Semerkand Way’e Gir'}</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Link>
            </div>
          </div>
        </section>

        {/* ANIMATED DIAGONAL CURTAIN SEAM & LIGHT BEAM (pixel-synced with clip-path) */}
        <div
          className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
        >
          <div
            className="h-full w-full"
            style={{
              transform: `translateX(${seamShiftPct}%)`,
              transition: `transform ${curtainTransition}`,
            }}
          >
            <svg
              className="h-full w-full overflow-visible"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id="diagBeam" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop
                    offset="0%"
                    stopColor={hovered === 'hd' ? '#FBBF24' : '#1FBECA'}
                    stopOpacity="0.92"
                  />
                  <stop
                    offset="50%"
                    stopColor={hovered === 'way' ? '#2DD4BF' : '#F59E0B'}
                    stopOpacity="1"
                  />
                  <stop
                    offset="100%"
                    stopColor={hovered === 'hd' ? '#1FBECA' : '#14B8A6'}
                    stopOpacity="0.92"
                  />
                </linearGradient>
                <linearGradient id="diagGlow" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#1FBECA" stopOpacity="0.24" />
                  <stop offset="50%" stopColor="#F59E0B" stopOpacity="0.34" />
                  <stop offset="100%" stopColor="#14B8A6" stopOpacity="0.24" />
                </linearGradient>
              </defs>
              {/* Soft outer curtain-edge shimmer */}
              <line
                x1="56"
                y1="0"
                x2="44"
                y2="100"
                stroke="url(#diagGlow)"
                strokeWidth="2.2"
              />
              {/* Crisp diagonal beam */}
              <line
                x1="56"
                y1="0"
                x2="44"
                y2="100"
                stroke="url(#diagBeam)"
                strokeWidth="0.42"
                className="animate-pulse-beam"
              />
            </svg>
          </div>
        </div>

        {/* CENTER INTERLOCKED DUAL-LOGO MEDALLION (HD + WAY) */}
        <div
          className="pointer-events-none absolute top-1/2 z-30 -translate-y-1/2 -translate-x-1/2"
          style={{
            left: hovered === 'hd' ? '64%' : hovered === 'way' ? '36%' : '50%',
            transition: `left ${curtainTransition}`,
          }}
        >
          <div className="relative flex h-[96px] w-[144px] items-center justify-center">
            {/* Soft dynamic halo behind interlocked medallions */}
            <div
              className="absolute inset-0 rounded-full blur-2xl"
              style={{
                transition: `background ${curtainTransition}, opacity ${curtainTransition}, transform ${curtainTransition}`,
                background:
                  hovered === 'hd'
                    ? 'radial-gradient(circle, rgba(251,191,36,0.52) 0%, rgba(19,166,179,0.22) 60%, transparent 100%)'
                    : hovered === 'way'
                      ? 'radial-gradient(circle, rgba(45,212,191,0.52) 0%, rgba(56,189,248,0.22) 60%, transparent 100%)'
                      : 'linear-gradient(90deg, rgba(251,191,36,0.34) 0%, rgba(19,166,179,0.34) 100%)',
                opacity: hovered === 'none' ? 0.85 : 1,
                transform: hovered === 'none' ? 'scale(1)' : 'scale(1.15)',
              }}
            />

            {/* LEFT RING — SEMERKAND HD */}
            <div
              className="absolute left-1/2 top-1/2 flex h-[76px] w-[76px] items-center justify-center rounded-full border-2 bg-[#06242C]/90 backdrop-blur-xl"
              style={{
                transition: `transform ${curtainTransition}, opacity 520ms ease, filter 520ms ease, box-shadow ${curtainTransition}, border-color 520ms ease`,
                zIndex: hovered === 'hd' ? 30 : 10,
                borderColor:
                  hovered === 'hd'
                    ? 'rgba(251, 191, 36, 0.95)'
                    : hovered === 'way'
                      ? 'rgba(251, 191, 36, 0.35)'
                      : 'rgba(251, 191, 36, 0.8)',
                boxShadow:
                  hovered === 'hd'
                    ? '0 0 38px rgba(251, 191, 36, 0.55), inset 0 0 18px rgba(251, 191, 36, 0.18)'
                    : '0 8px 28px rgba(0, 0, 0, 0.45)',
                transform:
                  hovered === 'hd'
                    ? 'translate(-50%, -50%) translateX(0px) scale(1.16)'
                    : hovered === 'way'
                      ? 'translate(-50%, -50%) translateX(-30px) scale(0.74)'
                      : 'translate(-50%, -50%) translateX(-22px) scale(1)',
                opacity: hovered === 'way' ? 0.38 : 1,
                filter: hovered === 'way' ? 'blur(1.2px) saturate(0.6)' : 'blur(0px)',
              }}
            >
              <BrandLogo
                src={hdMedallionLogo}
                alt="Semerkand HD"
                className="h-12 w-auto object-contain drop-shadow-[0_4px_12px_rgba(0,0,0,0.5)]"
                style={{
                  transition: `transform ${curtainTransition}`,
                  transform: hovered === 'none' ? 'translateX(-5px)' : 'translateX(0px)',
                }}
              />
            </div>

            {/* RIGHT RING — SEMERKAND WAY */}
            <div
              className="absolute left-1/2 top-1/2 flex h-[76px] w-[76px] items-center justify-center rounded-full border-2 bg-[#061826]/90 backdrop-blur-xl"
              style={{
                transition: `transform ${curtainTransition}, opacity 520ms ease, filter 520ms ease, box-shadow ${curtainTransition}, border-color 520ms ease`,
                zIndex: hovered === 'way' ? 30 : hovered === 'hd' ? 10 : 20,
                borderColor:
                  hovered === 'way'
                    ? 'rgba(45, 212, 191, 0.95)'
                    : hovered === 'hd'
                      ? 'rgba(45, 212, 191, 0.35)'
                      : 'rgba(45, 212, 191, 0.8)',
                boxShadow:
                  hovered === 'way'
                    ? '0 0 38px rgba(45, 212, 191, 0.55), inset 0 0 18px rgba(45, 212, 191, 0.18)'
                    : '0 8px 28px rgba(0, 0, 0, 0.45)',
                transform:
                  hovered === 'way'
                    ? 'translate(-50%, -50%) translateX(0px) scale(1.16)'
                    : hovered === 'hd'
                      ? 'translate(-50%, -50%) translateX(30px) scale(0.74)'
                      : 'translate(-50%, -50%) translateX(22px) scale(1)',
                opacity: hovered === 'hd' ? 0.38 : 1,
                filter: hovered === 'hd' ? 'blur(1.2px) saturate(0.6)' : 'blur(0px)',
              }}
            >
              <BrandLogo
                src={wayMedallionLogo}
                alt="Semerkand Way"
                className="h-12 w-auto object-contain drop-shadow-[0_4px_12px_rgba(0,0,0,0.5)]"
                style={{
                  transition: `transform ${curtainTransition}`,
                  transform: hovered === 'none' ? 'translateX(5px)' : 'translateX(0px)',
                }}
              />
            </div>

            {/* INTERLOCKING OVER-UNDER RING WEAVE ARC (HD passes over Way at top, Way over HD at bottom) */}
            <svg
              viewBox="0 0 144 96"
              className="pointer-events-none absolute inset-0 z-[25] h-full w-full"
              style={{
                opacity: hovered === 'none' ? 1 : 0,
                transition: 'opacity 260ms ease',
              }}
            >
              <path
                d="M 61.4 12.8 A 37 37 0 0 1 80.7 27.3"
                fill="none"
                stroke="#061826"
                strokeWidth="5.5"
                strokeLinecap="round"
              />
              <path
                d="M 61.4 12.8 A 37 37 0 0 1 80.7 27.3"
                fill="none"
                stroke="rgba(251, 191, 36, 0.88)"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>
      </div>

      {/* MOBILE STACKED DIAGONAL SPLIT (< md) */}
      <div className="flex md:hidden min-h-screen flex-col pt-16">
        <div
          className="relative flex-1 overflow-hidden px-6 py-10 flex flex-col justify-center"
          style={{ backgroundImage: hdGradient }}
        >
          {hd.backgroundImageUrl && (
            <>
              <img
                src={hd.backgroundImageUrl}
                alt=""
                className="pointer-events-none absolute inset-0 h-full w-full object-cover"
              />
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  backgroundImage: hdGradient,
                  opacity: (hd.backgroundOverlayOpacity ?? 72) / 100,
                }}
              />
            </>
          )}
          {hd.watermarkLogoUrl && (
            <img
              src={hd.watermarkLogoUrl}
              alt=""
              className="pointer-events-none absolute right-2 top-2 h-48 opacity-15 animate-float-slow"
            />
          )}
          <div className="relative z-10">
            <span className="mb-2 inline-flex w-fit items-center gap-1.5 rounded-full bg-black/25 px-3 py-1 text-[10px] font-bold tracking-widest uppercase">
              <Radio className="h-3 w-3 text-red-400 animate-pulse" /> {hd.topBadge}
            </span>
            <h2 className="text-3xl font-extrabold">
              {hd.titleMain} <span className="text-amber-300">{hd.titleAccent}</span>
            </h2>
            <p className="mt-1 text-sm text-cyan-50/90">{hd.tagline}</p>
            <div className="mt-5 flex gap-3">
              <Link
                to="/hd"
                className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-extrabold text-slate-950"
              >
                {hd.enterButtonText} <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/hd/canli"
                className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 py-3 text-sm font-bold"
              >
                <Play className="h-4 w-4 fill-current" /> {hd.liveButtonText}
              </Link>
            </div>
          </div>
        </div>

        <div className="relative h-8" style={{ backgroundColor: way.gradientFrom || '#050E17' }}>
          <div
            className="absolute inset-0"
            style={{
              backgroundColor: hd.gradientTo || '#13A6B3',
              clipPath: 'polygon(0 0, 100% 0, 0 100%)',
            }}
          />
          {/* Compact Interlocked Dual Medallion on Mobile */}
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-20 flex -translate-x-1/2 -translate-y-1/2 items-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-amber-400/80 bg-[#06242C]/95 shadow-lg">
              <BrandLogo src={hdMedallionLogo} alt="Semerkand HD" className="h-7 w-auto object-contain" />
            </div>
            <div className="-ml-3 flex h-11 w-11 items-center justify-center rounded-full border border-teal-400/80 bg-[#061826]/95 shadow-lg">
              <BrandLogo src={wayMedallionLogo} alt="Semerkand Way" className="h-7 w-auto object-contain" />
            </div>
          </div>
        </div>

        <div
          className="relative flex-1 overflow-hidden px-6 py-10 flex flex-col justify-center"
          style={{ backgroundImage: wayGradient }}
        >
          {way.backgroundImageUrl && (
            <>
              <img
                src={way.backgroundImageUrl}
                alt=""
                className="pointer-events-none absolute inset-0 h-full w-full object-cover"
              />
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  backgroundImage: wayGradient,
                  opacity: (way.backgroundOverlayOpacity ?? 78) / 100,
                }}
              />
            </>
          )}
          {way.watermarkLogoUrl && (
            <img
              src={way.watermarkLogoUrl}
              alt=""
              className="pointer-events-none absolute right-2 bottom-4 h-44 opacity-15 animate-float-reverse"
            />
          )}
          <div className="relative z-10">
            <span className="mb-2 inline-flex w-fit items-center gap-1.5 rounded-full bg-teal-500/20 px-3 py-1 text-[10px] font-bold tracking-widest text-teal-200 uppercase">
              <Sparkles className="h-3 w-3 text-teal-300" /> {way.topBadge}
            </span>
            <h2 className="text-3xl font-extrabold">
              {way.titleMain} <span className="text-teal-300">{way.titleAccent}</span>
            </h2>
            <p className="mt-1 text-sm text-slate-200">{way.tagline}</p>
            <div className="mt-5 flex gap-3">
              <Link
                to="/way"
                className="inline-flex items-center gap-2 rounded-xl bg-teal-400 px-5 py-3 text-sm font-extrabold text-slate-950"
              >
                {way.enterButtonText} <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/way/canli"
                className="inline-flex items-center gap-2 rounded-xl border border-teal-400/35 bg-teal-500/15 px-4 py-3 text-sm font-bold text-teal-100"
              >
                <Play className="h-4 w-4 fill-current" /> {way.liveButtonText}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
