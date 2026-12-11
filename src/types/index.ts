export type ChannelId = 'hd' | 'way';

export interface FooterLink {
  id: string;
  label: string;
  url: string;
  isExternal: boolean;
}

export interface FrequencyItem {
  id: string;
  platform: string;
  channelNo: string;
  details: string;
  image: string;
  active: boolean;
}

export interface SisterBrand {
  id: string;
  name: string;
  url: string;
  logo: string;
}

export interface SocialLink {
  id: string;
  platform: string;
  label: string;
  url: string;
}

export interface ChannelContact {
  address: string;
  phone: string;
  email: string;
  kep?: string;
  mapEmbedUrl: string;
}

export interface ChannelFooter {
  copyrightText: string;
  aboutLinks: FooterLink[];
  frequencies: FrequencyItem[];
  sisterBrands: SisterBrand[];
  socialLinks: SocialLink[];
}

export interface ChannelConfig {
  id: ChannelId;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  logo: string;
  logoHorizontal: string;
  theme: ChannelId;
  liveSourceType?: 'cdn' | 'youtube';
  liveYoutubeUrl?: string;
  liveStreamUrl: string;
  liveBackupUrl: string;
  liveTitle: string;
  liveSubtitle: string;
  livePoster: string;
  isLiveActive: boolean;
  useRelay?: boolean;
  scheduleWeekTitle: string;
  contact: ChannelContact;
  footer: ChannelFooter;
  programCount?: number;
  episodeCount?: number;
}

export interface SliderItem {
  id: string;
  channelId: ChannelId;
  title: string;
  subtitle: string;
  badge: string;
  imageUrl: string;
  linkUrl: string;
  buttonText: string;
  order: number;
  active: boolean;
}

export interface Category {
  id: string;
  channelId: ChannelId;
  name: string;
  slug: string;
  color: string;
  description: string;
  order: number;
  active: boolean;
  showInFooter: boolean;
}

export interface Program {
  id: string;
  channelId: ChannelId;
  categoryId: string;
  name: string;
  slug: string;
  slogan: string;
  presenter: string;
  description: string;
  coverImage: string;
  bannerImage: string;
  broadcastDay: string;
  featured: boolean;
  active: boolean;
}

export interface Episode {
  id: string;
  channelId: ChannelId;
  programId: string;
  episodeNo: number;
  title: string;
  description: string;
  videoUrl: string;
  thumbnailUrl: string;
  duration: string;
  publishedAt: string;
  views: number;
  isSuggested: boolean;
  isPopular: boolean;
}

export interface ScheduleEntry {
  id: string;
  channelId: ChannelId;
  dayIndex: number; // 0 = Pazartesi .. 6 = Pazar
  dayName: string;
  dateStr: string;
  startTime: string;
  endTime: string;
  title: string;
  subtitle: string;
  categoryName: string;
  color: string;
}

export interface CorporatePage {
  id: string;
  channelId: ChannelId;
  slug: string;
  title: string;
  content: string;
}

export interface InboxMessage {
  id: string;
  channelId: ChannelId;
  type: 'contact' | 'audience';
  fullName: string;
  email: string;
  phone: string;
  gender: string;
  wantsResponse: boolean;
  message: string;
  createdAt: string;
  isRead: boolean;
}

export interface ChannelBootstrap {
  channel: ChannelConfig;
  siblingChannel: ChannelConfig;
  categories: Category[];
  sliders: SliderItem[];
  programs: Program[];
  episodes: Episode[];
  schedules: ScheduleEntry[];
  pages: CorporatePage[];
}

export interface PortalSideConfig {
  topBadge: string;
  eyebrow: string;
  titleMain: string;
  titleAccent: string;
  tagline: string;
  description: string;
  enterButtonText: string;
  liveButtonText: string;
  tags: string[];
  logoUrl: string;
  watermarkLogoUrl: string;
  watermarkOpacity: number;
  backgroundImageUrl: string;
  backgroundOverlayOpacity: number;
  gradientFrom: string;
  gradientTo: string;
}

export interface PortalLandingConfig {
  portalBadgeText: string;
  centerLogoUrl: string;
  showAdminButton: boolean;
  hd: PortalSideConfig;
  way: PortalSideConfig;
}

export interface AdminUser {
  id: string;
  username: string;
  displayName: string;
  email: string;
  phone: string;
  role: 'superadmin' | 'admin';
  active: boolean;
  mustChangePassword: boolean;
  createdAt?: string | null;
  updatedAt?: string | null;
  lastLoginAt?: string | null;
  lastLoginIp?: string | null;
  lastLoginDevice?: string | null;
}

export interface BlockedIpEntry {
  ip: string;
  reason: string;
  blockedAt: string;
  expiresAt: string | null;
  autoBlocked: boolean;
  failedCount: number;
  lastDevice: string;
  lastEmail: string;
}

export interface SecurityLogEntry {
  id: string;
  ts: string;
  ip: string;
  device: string;
  userAgent: string;
  method: string;
  path: string;
  event: string;
  severity: 'info' | 'warn' | 'critical';
  email: string;
  detail: string;
}

export interface ClientRequestSample {
  ts: string;
  method: string;
  path: string;
  query: string;
  status: number;
  referer: string;
}

export interface LiveClientEntry {
  ip: string;
  device: string;
  userAgent: string;
  country?: string;
  acceptLanguage?: string;
  referer?: string;
  requestCount: number;
  failedCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
  lastPath: string;
  isBlocked: boolean;
  isYou: boolean;
  behaviorLevel?: 'normal' | 'bot' | 'suspicious' | 'admin';
  behaviorLabel?: string;
  behaviorDetail?: string;
  topPaths?: { path: string; count: number }[];
  recentRequests?: ClientRequestSample[];
}

export interface SecurityOverview {
  yourIp: string;
  stats: {
    totalRequests15m: number;
    activeIps15m: number;
    failedAuth24h: number;
    activeBlocks: number;
    totalLogs: number;
  };
  liveClients: LiveClientEntry[];
  blockedIps: BlockedIpEntry[];
  logs: SecurityLogEntry[];
}

export interface MediaPlaybackItem {
  id: string;
  channelId: ChannelId;
  title: string;
  subtitle?: string;
  url: string;
  poster?: string;
  isLive?: boolean;
  originPath?: string;
}
