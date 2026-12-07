import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MediaPlayerProvider } from './context/MediaPlayerContext';
import { FloatingMiniPlayer } from './components/FloatingMiniPlayer';
import { PortalLanding } from './pages/PortalLanding';
import { ChannelLayout } from './components/ChannelLayout';
import { ChannelHome } from './pages/ChannelHome';
import { LivePage } from './pages/LivePage';
import { SchedulePage } from './pages/SchedulePage';
import { ProgramsPage } from './pages/ProgramsPage';
import { ProgramDetailPage } from './pages/ProgramDetailPage';
import { CorporatePage } from './pages/CorporatePage';
import { ContactAndAudiencePage } from './pages/ContactAndAudiencePage';
import { SearchPage } from './pages/SearchPage';
import { AdminDashboard } from './pages/admin/AdminDashboard';

export const App: React.FC = () => {
  return (
    <MediaPlayerProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<PortalLanding />} />

          {/* SEMERKAND HD */}
          <Route path="/hd" element={<ChannelLayout channelId="hd" />}>
            <Route index element={<ChannelHome />} />
            <Route path="canli" element={<LivePage />} />
            <Route path="yayin-akisi" element={<SchedulePage />} />
            <Route path="programlar" element={<ProgramsPage />} />
            <Route path="program/:slug" element={<ProgramDetailPage />} />
            <Route path="sayfa/:slug" element={<CorporatePage />} />
            <Route path="iletisim" element={<ContactAndAudiencePage mode="contact" />} />
            <Route path="izleyici-temsilcisi" element={<ContactAndAudiencePage mode="audience" />} />
            <Route path="ara" element={<SearchPage />} />
          </Route>

          {/* SEMERKAND WAY */}
          <Route path="/way" element={<ChannelLayout channelId="way" />}>
            <Route index element={<ChannelHome />} />
            <Route path="canli" element={<LivePage />} />
            <Route path="yayin-akisi" element={<SchedulePage />} />
            <Route path="programlar" element={<ProgramsPage />} />
            <Route path="program/:slug" element={<ProgramDetailPage />} />
            <Route path="sayfa/:slug" element={<CorporatePage />} />
            <Route path="iletisim" element={<ContactAndAudiencePage mode="contact" />} />
            <Route path="izleyici-temsilcisi" element={<ContactAndAudiencePage mode="audience" />} />
            <Route path="ara" element={<SearchPage />} />
          </Route>

          {/* HIDDEN UNIFIED DUAL-CHANNEL ADMIN PANEL */}
          <Route path="/x/admin" element={<AdminDashboard />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <FloatingMiniPlayer />
      </BrowserRouter>
    </MediaPlayerProvider>
  );
};

export default App;
