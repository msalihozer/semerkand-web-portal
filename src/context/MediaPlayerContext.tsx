import React, { createContext, useContext, useState, useCallback } from 'react';
import { MediaPlaybackItem } from '../types';

interface MediaPlayerContextValue {
  backgroundMedia: MediaPlaybackItem | null;
  backgroundTime: number;
  backgroundShouldPlay: boolean;
  volume: number;
  muted: boolean;
  brightness: number;
  playbackRate: number;
  setVolume: (v: number) => void;
  setMuted: (m: boolean) => void;
  setBrightness: (b: number) => void;
  setPlaybackRate: (r: number) => void;
  sendToBackground: (item: MediaPlaybackItem, currentTime: number, shouldPlay: boolean) => void;
  clearBackground: () => void;
  inlineActiveId: string | null;
  setInlineActiveId: (id: string | null) => void;
}

const MediaPlayerContext = createContext<MediaPlayerContextValue | null>(null);

export const MediaPlayerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [backgroundMedia, setBackgroundMedia] = useState<MediaPlaybackItem | null>(null);
  const [backgroundTime, setBackgroundTime] = useState(0);
  const [backgroundShouldPlay, setBackgroundShouldPlay] = useState(true);
  const [inlineActiveId, setInlineActiveId] = useState<string | null>(null);

  const [volume, setVolumeState] = useState(0.85);
  const [muted, setMuted] = useState(false);
  const [brightness, setBrightnessState] = useState(100);
  const [playbackRate, setPlaybackRate] = useState(1);

  const setVolume = useCallback((v: number) => {
    setVolumeState(Math.max(0, Math.min(1, v)));
  }, []);

  const setBrightness = useCallback((b: number) => {
    setBrightnessState(Math.max(40, Math.min(120, Math.round(b))));
  }, []);

  const sendToBackground = useCallback(
    (item: MediaPlaybackItem, currentTime: number, shouldPlay: boolean) => {
      setBackgroundMedia(item);
      setBackgroundTime(currentTime);
      setBackgroundShouldPlay(shouldPlay);
    },
    []
  );

  const clearBackground = useCallback(() => {
    setBackgroundMedia(null);
    setBackgroundTime(0);
  }, []);

  return (
    <MediaPlayerContext.Provider
      value={{
        backgroundMedia,
        backgroundTime,
        backgroundShouldPlay,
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
        inlineActiveId,
        setInlineActiveId,
      }}
    >
      {children}
    </MediaPlayerContext.Provider>
  );
};

export function useMediaPlayer() {
  const ctx = useContext(MediaPlayerContext);
  if (!ctx) throw new Error('useMediaPlayer must be used inside MediaPlayerProvider');
  return ctx;
}
