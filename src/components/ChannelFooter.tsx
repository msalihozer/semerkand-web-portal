import React from 'react';
import { Link } from 'react-router-dom';
import { Facebook, Youtube, Instagram, Twitter, Globe, ExternalLink } from 'lucide-react';
import { useChannelData } from '../context/ChannelDataContext';
import { BrandLogo } from './BrandLogo';

const SocialIcon: React.FC<{ platform: string }> = ({ platform }) => {
  const p = platform.toLowerCase();
  if (p.includes('facebook')) return <Facebook className="h-5 w-5" />;
  if (p.includes('youtube')) return <Youtube className="h-5 w-5" />;
  if (p.includes('instagram')) return <Instagram className="h-5 w-5" />;
  if (p.includes('twitter') || p === 'x') return <Twitter className="h-5 w-5" />;
  return <Globe className="h-5 w-5" />;
};

export const ChannelFooter: React.FC = () => {
  const { channelId, data } = useChannelData();
  if (!data) return null;

  const { channel, siblingChannel, categories } = data;
  const footer = channel.footer;
  const footerCategories = categories.filter((c) => c.showInFooter !== false);
  const activeFrequencies = (footer.frequencies || []).filter((f) => f.active !== false);

  return (
    <footer className="bg-[#2B2B2B] text-slate-300 border-t border-white/10">
      {/* Main Footer Content — Preserves the iconic Semerkand 5-column visual balance, fully dynamic & bug-free */}
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-14">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12 items-start">
          {/* Column 1: Sibling Channel Quick Access */}
          <div className="md:col-span-2 flex flex-col items-center md:items-start text-center md:text-left">
            <span className="mb-3 text-[10px] font-bold tracking-[0.2em] uppercase text-slate-400">
              Kardeş Kanal
            </span>
            <Link
              to={`/${siblingChannel.id}`}
              className="group inline-flex flex-col items-center md:items-start gap-3 rounded-xl border border-white/8 bg-white/[0.03] p-4 transition-all hover:border-teal-400/40 hover:bg-white/[0.06]"
            >
              <BrandLogo
                src={siblingChannel.logo}
                alt={siblingChannel.name}
                className="h-14 w-auto object-contain transition-transform group-hover:scale-105"
              />
              <span className="text-xs font-semibold text-slate-300 group-hover:text-teal-300">
                {siblingChannel.shortName}’e Geç →
              </span>
            </Link>
            <Link
              to={`/${siblingChannel.id}/sayfa/kunye`}
              className="mt-3 text-xs text-slate-400 transition-colors hover:text-[#1FBECA]"
            >
              {siblingChannel.shortName} Künye
            </Link>
          </div>

          {/* Column 2: Active Channel Crest + Slogan + Copyright */}
          <div className="md:col-span-3 flex flex-col items-center text-center">
            <Link to={`/${channelId}`} className="mb-4 inline-block">
              <BrandLogo
                src={channel.logo}
                alt={channel.name}
                className="h-22 w-auto object-contain drop-shadow-md"
              />
            </Link>
            <p className="font-serif-accent text-base italic text-slate-200 leading-snug max-w-[220px]">
              {channel.tagline}
            </p>
            <p className="mt-4 text-xs text-slate-400 leading-relaxed">
              {footer.copyrightText}
            </p>
          </div>

          {/* Column 3: HAKKINDA / SİTE HARİTASI (Dynamic from Admin) */}
          <div className="md:col-span-2">
            <h4 className="mb-4 text-lg font-extrabold tracking-wide text-slate-400 uppercase">
              HAKKINDA
            </h4>
            <ul className="space-y-2.5 text-sm">
              {(footer.aboutLinks || []).map((link) => (
                <li key={link.id} className="flex items-start gap-2.5">
                  <span className="mt-2 h-1.5 w-1.5 rounded-full bg-slate-500 shrink-0" />
                  {link.isExternal || link.url.startsWith('http') ? (
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-slate-300 transition-colors hover:text-[#1FBECA]"
                    >
                      <span>{link.label}</span>
                      <ExternalLink className="h-3 w-3 opacity-50" />
                    </a>
                  ) : (
                    <Link
                      to={link.url}
                      className="text-slate-300 transition-colors hover:text-[#1FBECA]"
                    >
                      {link.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>

          {/* Column 4: KATEGORİLER (Dynamic from Channel Categories) */}
          <div className="md:col-span-2">
            <h4 className="mb-4 text-lg font-extrabold tracking-wide text-slate-400 uppercase">
              KATEGORİLER
            </h4>
            <ul className="space-y-2.5 text-sm">
              {footerCategories.map((cat) => (
                <li key={cat.id} className="flex items-start gap-2.5">
                  <span
                    className="mt-2 h-1.5 w-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: cat.color || '#1FBECA' }}
                  />
                  <Link
                    to={`/${channelId}/programlar?kategori=${cat.slug}`}
                    className="text-slate-300 transition-colors hover:text-[#1FBECA]"
                  >
                    {cat.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 5: FREKANS & PLATFORM BADGES (Dynamic from Admin) */}
          <div className="md:col-span-3 flex flex-col gap-3">
            {activeFrequencies.map((freq) => (
              <div
                key={freq.id}
                className="group overflow-hidden rounded-xl border border-white/10 bg-[#363636] transition-all hover:border-[#1FBECA]/50 hover:scale-[1.02]"
              >
                {freq.image ? (
                  <img
                    src={freq.image}
                    alt={`${freq.platform} ${freq.channelNo}`}
                    title={freq.details}
                    className="w-full max-h-16 object-contain grayscale brightness-90 transition-all duration-200 group-hover:grayscale-0 group-hover:brightness-100"
                  />
                ) : (
                  <div className="px-3.5 py-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold tracking-wider text-white uppercase">
                        {freq.platform}
                      </span>
                      <span className="rounded bg-[#1FBECA]/20 px-2 py-0.5 text-[10px] font-bold text-[#1FBECA]">
                        {freq.channelNo}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400 leading-tight">{freq.details}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Copyright / Sister Brands + Social Links Bar */}
      <div className="border-t border-white/15 bg-[#242424]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-5 px-4 py-5 sm:px-6 md:flex-row">
          {/* Sister Brands (Dynamic) */}
          <div className="flex flex-wrap items-center justify-center gap-6 md:justify-start">
            {(footer.sisterBrands || []).map((brand) => (
              <a
                key={brand.id}
                href={brand.url}
                target="_blank"
                rel="noopener noreferrer"
                title={brand.name}
                className="opacity-70 grayscale transition-all duration-200 hover:opacity-100 hover:grayscale-0"
              >
                {brand.logo ? (
                  <img
                    src={brand.logo}
                    alt={brand.name}
                    className="h-7 w-auto object-contain"
                  />
                ) : (
                  <span className="text-xs font-bold tracking-wide text-slate-300 uppercase">
                    {brand.name}
                  </span>
                )}
              </a>
            ))}
          </div>

          {/* Social Links (Dynamic) */}
          <div className="flex items-center gap-3">
            {(footer.socialLinks || []).map((soc) => (
              <a
                key={soc.id}
                href={soc.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={soc.label}
                title={soc.label}
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/8 text-slate-200 transition-all hover:bg-[#1FBECA] hover:text-slate-950"
              >
                <SocialIcon platform={soc.platform} />
              </a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
};
