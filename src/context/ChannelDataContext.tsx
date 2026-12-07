import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { ChannelBootstrap, ChannelId } from '../types';
import { apiFetch } from '../utils/api';

interface ChannelDataContextValue {
  channelId: ChannelId;
  data: ChannelBootstrap | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

const ChannelDataContext = createContext<ChannelDataContextValue | null>(null);

export const ChannelDataProvider: React.FC<{
  channelId: ChannelId;
  children: React.ReactNode;
}> = ({ channelId, children }) => {
  const [data, setData] = useState<ChannelBootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<ChannelBootstrap>(`/api/channels/${channelId}/bootstrap`);
      setData(res);
      document.title = `${res.channel.shortName} | Semerkand Yayın Portalı`;
    } catch (err: any) {
      setError(err.message || 'Kanal verileri yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [channelId]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <ChannelDataContext.Provider value={{ channelId, data, loading, error, refresh: load }}>
      {children}
    </ChannelDataContext.Provider>
  );
};

export function useChannelData() {
  const ctx = useContext(ChannelDataContext);
  if (!ctx) throw new Error('useChannelData must be used inside ChannelDataProvider');
  return ctx;
}
