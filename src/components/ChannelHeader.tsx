import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Radio,
  Search,
  Menu,
  X,
  ChevronDown,
  ArrowLeftRight,
  Calendar,
  LayoutGrid,
  Tv2,
} from 'lucide-react';
import { useChannelData } from '../context/ChannelDataContext';
import { BrandLogo } from './BrandLogo';

export const ChannelHeader: React.FC = () => {
  const { channelId, data } = useChannelData();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [megaOpen, setMegaOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');

  if (!data) return null;
  const { channel, siblingChannel, categories, programs } = data;
  const isWay = channelId === 'way';
  const base = `/${channelId}`;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    navigate(`${base}/ara?q=${encodeURIComponent(query.trim())}`);
    setSearchOpen(false);
    setMobileOpen(false);
  };

  return (
    <header
      className={`sticky top-0 z-40 border-b backdrop-blur-xl transition-colors ${
        isWay
          ? 'border-white/10 bg-[#071826]/90 text-white'
          : 'border-slate-200/80 bg-white/92 text-slate-900'
      }`}
    >
      {/* Subtle Top Utility Ribbon */}
      <div
        className={`border-b text-[11px] font-medium ${
          isWay
            ? 'border-white/8 bg-[#05111B] text-slate-300'
            : 'border-slate-100 bg-slate-50 text-slate-600'
        }`}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-1.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className={`inline-flex items-center gap-1.5 font-semibold transition-colors ${
                isWay ? 'hover:text-teal-300' : 'hover:text-[#0F9EA8]'
              }`}
            >
              <Tv2 className="h-3.5 w-3.5" />
              <span>Kanal Seçimi</span>
            </Link>
            <span className="opacity-30">|</span>
            <span className="hidden sm:inline opacity-80">{channel.liveSubtitle}</span>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to={`/${siblingChannel.id}`}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-bold transition-all ${
                isWay
                  ? 'bg-amber-400/15 text-amber-300 hover:bg-amber-400/25'
                  : 'bg-[#0B2235] text-teal-300 hover:bg-[#11374F]'
              }`}
            >
              <ArrowLeftRight className="h-3 w-3" />
              <span>{siblingChannel.shortName}’e Geç</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Main Nav Bar */}
      <div className="mx-auto flex h-18 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        {/* Channel Brand Logo (Animated 3D Broadcast Crest + Crisp Wordmark) */}
        <Link to={base} className="flex items-center gap-2.5 shrink-0 group">
          <BrandLogo
            src={channel.logo}
            alt={channel.name}
            className="h-11 sm:h-12 w-auto object-contain transition-transform group-hover:scale-105 drop-shadow-sm"
          />
          <div className="leading-none">
            <span
              className={`block text-base sm:text-lg font-extrabold tracking-tight ${
                isWay ? 'text-white' : 'text-slate-900'
              }`}
            >
              SEMERKAND{' '}
              <span className={isWay ? 'text-teal-300' : 'text-amber-500'}>
                {isWay ? 'WAY' : 'HD'}
              </span>
            </span>
            <span
              className={`hidden sm:block mt-0.5 text-[10px] font-semibold tracking-wider uppercase ${
                isWay ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              {isWay ? 'Avrupa & Uluslararası' : 'Kalbe Doğru'}
            </span>
          </div>
        </Link>

        {/* Desktop Nav Links */}
        <nav className="hidden lg:flex items-center gap-1">
          <NavLink
            to={base}
            end
            className={({ isActive }) =>
              `rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
                isActive
                  ? isWay
                    ? 'bg-teal-400/15 text-teal-300'
                    : 'bg-[#0F9EA8]/10 text-[#0F9EA8]'
                  : isWay
                    ? 'text-slate-200 hover:bg-white/8 hover:text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
              }`
            }
          >
            Anasayfa
          </NavLink>

          {/* Mega Menu for Programs */}
          <div
            className="relative"
            onMouseEnter={() => setMegaOpen(true)}
            onMouseLeave={() => setMegaOpen(false)}
          >
            <NavLink
              to={`${base}/programlar`}
              className={({ isActive }) =>
                `inline-flex items-center gap-1 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
                  isActive
                    ? isWay
                      ? 'bg-teal-400/15 text-teal-300'
                      : 'bg-[#0F9EA8]/10 text-[#0F9EA8]'
                    : isWay
                      ? 'text-slate-200 hover:bg-white/8 hover:text-white'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
                }`
              }
            >
              <LayoutGrid className="h-4 w-4 opacity-75" />
              <span>Programlar</span>
              <ChevronDown className="h-3.5 w-3.5 opacity-70" />
            </NavLink>

            {megaOpen && (
              <div
                className={`absolute left-0 top-full w-[640px] rounded-2xl border p-5 shadow-2xl ${
                  isWay
                    ? 'border-white/15 bg-[#0A1F30] text-white'
                    : 'border-slate-200 bg-white text-slate-900'
                }`}
              >
                <div className="grid grid-cols-12 gap-5">
                  <div className="col-span-5 border-r border-current/10 pr-4">
                    <p className="mb-2.5 text-[11px] font-bold tracking-wider uppercase opacity-60">
                      Kategoriler
                    </p>
                    <ul className="space-y-1">
                      <li>
                        <Link
                          to={`${base}/programlar`}
                          onClick={() => setMegaOpen(false)}
                          className={`block rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                            isWay ? 'hover:bg-white/10 text-teal-300' : 'hover:bg-slate-100 text-[#0F9EA8]'
                          }`}
                        >
                          Tüm Programlar ({programs.length})
                        </Link>
                      </li>
                      {categories.map((cat) => (
                        <li key={cat.id}>
                          <Link
                            to={`${base}/programlar?kategori=${cat.slug}`}
                            onClick={() => setMegaOpen(false)}
                            className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                              isWay ? 'hover:bg-white/10 text-slate-200' : 'hover:bg-slate-100 text-slate-700'
                            }`}
                          >
                            <span
                              className="h-2 w-2 rounded-full shrink-0"
                              style={{ backgroundColor: cat.color }}
                            />
                            <span className="truncate">{cat.name}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="col-span-7">
                    <p className="mb-2.5 text-[11px] font-bold tracking-wider uppercase opacity-60">
                      Öne Çıkan Programlar
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {programs.slice(0, 8).map((prg) => (
                        <Link
                          key={prg.id}
                          to={`${base}/program/${prg.slug}`}
                          onClick={() => setMegaOpen(false)}
                          className={`flex items-center gap-2.5 rounded-xl p-2 transition-colors ${
                            isWay ? 'hover:bg-white/10' : 'hover:bg-slate-50'
                          }`}
                        >
                          <img
                            src={prg.coverImage}
                            alt={prg.name}
                            className="h-9 w-12 rounded-lg object-cover shrink-0 bg-slate-800"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold">{prg.name}</p>
                            <p className="truncate text-[10px] opacity-65">{prg.broadcastDay || prg.presenter}</p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <NavLink
            to={`${base}/yayin-akisi`}
            className={({ isActive }) =>
              `inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
                isActive
                  ? isWay
                    ? 'bg-teal-400/15 text-teal-300'
                    : 'bg-[#0F9EA8]/10 text-[#0F9EA8]'
                  : isWay
                    ? 'text-slate-200 hover:bg-white/8 hover:text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
              }`
            }
          >
            <Calendar className="h-4 w-4 opacity-75" />
            <span>Yayın Akışı</span>
          </NavLink>

          <NavLink
            to={`${base}/iletisim`}
            className={({ isActive }) =>
              `rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
                isActive
                  ? isWay
                    ? 'bg-teal-400/15 text-teal-300'
                    : 'bg-[#0F9EA8]/10 text-[#0F9EA8]'
                  : isWay
                    ? 'text-slate-200 hover:bg-white/8 hover:text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
              }`
            }
          >
            İletişim
          </NavLink>
        </nav>

        {/* Right Actions: Live Button + Search + Mobile Menu */}
        <div className="flex items-center gap-2.5">
          <Link
            to={`${base}/canli`}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-red-600 to-rose-600 px-4 py-2 text-xs sm:text-sm font-extrabold text-white shadow-[0_6px_20px_rgba(220,38,38,0.35)] transition-transform hover:scale-105"
          >
            <Radio className="h-4 w-4 animate-pulse" />
            <span>CANLI YAYIN</span>
          </Link>

          <button
            onClick={() => setSearchOpen((s) => !s)}
            className={`rounded-full p-2.5 transition-colors ${
              isWay
                ? 'bg-white/8 text-slate-200 hover:bg-white/15'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
            aria-label="Ara"
          >
            <Search className="h-4 w-4" />
          </button>

          <button
            onClick={() => setMobileOpen((o) => !o)}
            className={`lg:hidden rounded-xl p-2 ${
              isWay ? 'bg-white/10 text-white' : 'bg-slate-100 text-slate-800'
            }`}
            aria-label="Menü"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Expandable Search Bar */}
      {searchOpen && (
        <div
          className={`border-t px-4 py-3 ${
            isWay ? 'border-white/10 bg-[#0A1E2F]' : 'border-slate-200 bg-slate-50'
          }`}
        >
          <form onSubmit={handleSearch} className="mx-auto flex max-w-2xl gap-2">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`${channel.shortName} içinde program, bölüm veya yayın akışı ara...`}
              autoFocus
              className={`flex-1 rounded-xl border px-4 py-2.5 text-sm outline-none ${
                isWay
                  ? 'border-white/15 bg-[#061420] text-white placeholder:text-slate-400 focus:border-teal-400'
                  : 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-[#0F9EA8]'
              }`}
            />
            <button
              type="submit"
              className={`rounded-xl px-5 py-2.5 text-sm font-bold text-slate-950 ${
                isWay ? 'bg-teal-400 hover:bg-teal-300' : 'bg-amber-400 hover:bg-amber-300'
              }`}
            >
              Ara
            </button>
          </form>
        </div>
      )}

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className={`lg:hidden border-t px-4 py-4 space-y-2 ${
            isWay ? 'border-white/10 bg-[#071826]' : 'border-slate-200 bg-white'
          }`}
        >
          {[
            { to: base, label: 'Anasayfa' },
            { to: `${base}/programlar`, label: 'Programlar' },
            { to: `${base}/yayin-akisi`, label: 'Haftalık Yayın Akışı' },
            { to: `${base}/canli`, label: 'Canlı Yayın' },
            { to: `${base}/izleyici-temsilcisi`, label: 'İzleyici Temsilcisi' },
            { to: `${base}/iletisim`, label: 'İletişim' },
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={`block rounded-xl px-4 py-2.5 text-sm font-semibold ${
                isWay ? 'hover:bg-white/10 text-white' : 'hover:bg-slate-100 text-slate-800'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </div>
      )}
    </header>
  );
};
