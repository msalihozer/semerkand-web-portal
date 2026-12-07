import React from 'react';
import { Outlet } from 'react-router-dom';
import { ChannelId } from '../types';
import { ChannelDataProvider, useChannelData } from '../context/ChannelDataContext';
import { ChannelHeader } from './ChannelHeader';
import { ChannelFooter } from './ChannelFooter';

const ChannelShellInner: React.FC = () => {
  const { channelId, loading, error, refresh } = useChannelData();
  const isWay = channelId === 'way';

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors ${
        isWay ? 'bg-[#071622] text-slate-100' : 'bg-[#F6F9FA] text-slate-900'
      }`}
    >
      <ChannelHeader />
      <main className="flex-1">
        {loading ? (
          <div className="flex min-h-[60vh] items-center justify-center">
            <div className="flex flex-col items-center gap-3">
              <div
                className={`h-11 w-11 animate-spin rounded-full border-4 ${
                  isWay
                    ? 'border-white/15 border-t-teal-400'
                    : 'border-slate-200 border-t-[#0F9EA8]'
                }`}
              />
              <span className="text-xs font-semibold opacity-70">Yayın bilgileri yükleniyor...</span>
            </div>
          </div>
        ) : error ? (
          <div className="mx-auto max-w-lg px-4 py-20 text-center">
            <p className="text-sm font-semibold text-rose-500">{error}</p>
            <button
              onClick={refresh}
              className="mt-4 rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-bold text-slate-950"
            >
              Tekrar Dene
            </button>
          </div>
        ) : (
          <Outlet />
        )}
      </main>
      <ChannelFooter />
    </div>
  );
};

export const ChannelLayout: React.FC<{ channelId: ChannelId }> = ({ channelId }) => {
  return (
    <ChannelDataProvider channelId={channelId}>
      <ChannelShellInner />
    </ChannelDataProvider>
  );
};
