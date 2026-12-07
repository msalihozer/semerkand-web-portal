import React, { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FileText, ChevronRight } from 'lucide-react';
import { useChannelData } from '../context/ChannelDataContext';
import { sanitizeClientHtml } from '../utils/api';

export const CorporatePage: React.FC = () => {
  const { slug } = useParams();
  const { channelId, data } = useChannelData();
  const page = data?.pages.find((p) => p.slug === slug);
  const safeContent = useMemo(() => sanitizeClientHtml(page?.content || ''), [page?.content]);

  if (!data) return null;

  const isWay = channelId === 'way';
  const base = `/${channelId}`;

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <div
            className={`rounded-3xl border p-6 sm:p-10 ${
              isWay ? 'border-white/10 bg-[#0B2031]' : 'border-slate-200 bg-white shadow-sm'
            }`}
          >
            {page ? (
              <>
                <div className="mb-6 flex items-center gap-3 border-b border-current/10 pb-5">
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                      isWay ? 'bg-teal-400/15 text-teal-300' : 'bg-[#0F9EA8]/10 text-[#0F9EA8]'
                    }`}
                  >
                    <FileText className="h-5 w-5" />
                  </div>
                  <div>
                    <span className="text-[11px] font-bold tracking-widest uppercase opacity-60">
                      {data.channel.name} • Kurumsal
                    </span>
                    <h1 className="text-2xl sm:text-3xl font-extrabold">{page.title}</h1>
                  </div>
                </div>
                <div
                  className="prose-semerkand text-sm sm:text-base opacity-90"
                  dangerouslySetInnerHTML={{ __html: safeContent }}
                />
              </>
            ) : (
              <div className="py-12 text-center">
                <h1 className="text-xl font-bold">Sayfa Bulunamadı</h1>
                <p className="mt-2 text-sm opacity-70">Bu kurumsal sayfa henüz oluşturulmamış.</p>
              </div>
            )}
          </div>
        </div>

        <aside className="lg:col-span-4">
          <div
            className={`rounded-2xl border p-5 ${
              isWay ? 'border-white/10 bg-[#0B2031]' : 'border-slate-200 bg-white'
            }`}
          >
            <h3 className="mb-4 text-xs font-extrabold tracking-widest uppercase opacity-60">
              Kurumsal Sayfalar
            </h3>
            <ul className="space-y-1.5">
              {data.pages.map((p) => (
                <li key={p.id}>
                  <Link
                    to={`${base}/sayfa/${p.slug}`}
                    className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                      p.slug === slug
                        ? isWay
                          ? 'bg-teal-400 text-slate-950'
                          : 'bg-[#0F9EA8] text-white'
                        : isWay
                          ? 'hover:bg-white/8'
                          : 'hover:bg-slate-100'
                    }`}
                  >
                    <span>{p.title}</span>
                    <ChevronRight className="h-4 w-4 opacity-70" />
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  to={`${base}/izleyici-temsilcisi`}
                  className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold ${
                    isWay ? 'hover:bg-white/8' : 'hover:bg-slate-100'
                  }`}
                >
                  <span>İzleyici Temsilcisi</span>
                  <ChevronRight className="h-4 w-4 opacity-70" />
                </Link>
              </li>
              <li>
                <Link
                  to={`${base}/iletisim`}
                  className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold ${
                    isWay ? 'hover:bg-white/8' : 'hover:bg-slate-100'
                  }`}
                >
                  <span>Bize Ulaşın</span>
                  <ChevronRight className="h-4 w-4 opacity-70" />
                </Link>
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
};
