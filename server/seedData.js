import bcrypt from 'bcryptjs';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { inspectAndParseExcel } from './excelParser.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LOCAL_DOCUMENTS_DIR = path.resolve(__dirname, '../documents');

function findLegacyExcel() {
  try {
    if (!fs.existsSync(LOCAL_DOCUMENTS_DIR)) return null;
    const files = fs.readdirSync(LOCAL_DOCUMENTS_DIR).filter((f) => f.endsWith('.xlsx'));
    return files.length > 0 ? path.join(LOCAL_DOCUMENTS_DIR, files[0]) : null;
  } catch {
    return null;
  }
}

export function getDefaultPortalLanding() {
  return {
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
}

export async function buildInitialDatabase() {
  const initialPwd = process.env.ADMIN_INITIAL_PASSWORD || 'Passw0rd3402*';
  const adminPasswordHash = bcrypt.hashSync(initialPwd, 12);

  let hdScheduleEntries = [];
  let hdWeekTitle = '2-8 KASIM 2026 • 44. HAFTA';

  const excelPath = findLegacyExcel();
  if (excelPath) {
    try {
      const parsed = await inspectAndParseExcel(excelPath, '2-8 KASIM 2026');
      hdScheduleEntries = parsed.entries.map((e, i) => ({
        ...e,
        id: `hd-sch-${i + 1}`,
        channelId: 'hd',
      }));
      hdWeekTitle = parsed.weekTitle || hdWeekTitle;
    } catch (err) {
      console.warn('Seed Excel parse warning:', err.message);
    }
  }

  // Semerkand Way weekly schedule (European + multilingual + selected core broadcasts)
  const wayDayNames = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
  const wayDates = ['02.11.2026', '03.11.2026', '04.11.2026', '05.11.2026', '06.11.2026', '07.11.2026', '08.11.2026'];
  const multilingualSlot = [
    { title: 'Auf Ein Wort (Almanca Sohbet)', sub: 'Avrupa İrşad Kuşağı' },
    { title: 'Divan (Arapça Sohbet)', sub: 'Uluslararası Sohbet' },
    { title: 'Hâcegân (Kürtçe Sohbet)', sub: 'Gönül Sohbetleri' },
    { title: 'Boşnakça Sohbet', sub: 'Balkanlar Özel Kuşağı' },
    { title: 'Rusça Sohbet', sub: 'Avrasya Özel Kuşağı' },
    { title: 'Dergah Sohbetleri', sub: 'Hafta Sonu Özel' },
    { title: 'Dergah Sohbetleri', sub: 'Pazar Özel' },
  ];

  const wayScheduleEntries = [];
  let wIdx = 1;
  for (let d = 0; d < 7; d++) {
    const slots = [
      { start: '00:00', end: '01:00', title: 'İrfan Sofrası', sub: 'Gönül Sohbetleri', cat: 'Dini Programlar', color: '#14B8A6' },
      { start: '01:00', end: '02:30', title: 'Beş Vakit Bir Şehir', sub: d % 2 === 0 ? 'Çanakkale • Tarih & Kültür' : 'Eskişehir • Kültür Gezisi', cat: 'Kültürel Programlar', color: '#F59E0B' },
      { start: '02:30', end: '03:30', title: 'Son İnci', sub: 'Siyer-i Nebi Okumaları', cat: 'Dini Programlar', color: '#14B8A6' },
      { start: '03:30', end: '04:30', title: multilingualSlot[d].title, sub: multilingualSlot[d].sub, cat: 'Avrupa & Çok Dilli', color: '#6366F1' },
      { start: '06:00', end: '07:00', title: 'Hatm-i Şerif', sub: `Kerim Öztürk • Cüz ${18 + d}`, cat: 'Dini Programlar', color: '#14B8A6' },
      { start: '07:00', end: '08:30', title: 'Tefsir-i Mevakib', sub: `Cüz ${18 + d} • Ses: Cengiz Demir`, cat: 'Dini Programlar', color: '#14B8A6' },
      { start: '08:30', end: '10:00', title: 'Neşeli Petek', sub: `Bölüm ${34 + d} • Çocuk Kuşağı`, cat: 'Çocuk Kuşağı', color: '#10B981' },
      { start: '10:00', end: '11:30', title: 'Saliha Hanımlar', sub: 'Aile ve Maneviyat', cat: 'Kadın & Aile', color: '#EC4899' },
      { start: '12:00', end: '13:30', title: 'Hâcegân Sohbetleri', sub: 'Avrupa ve Anadolu Buluşmaları', cat: 'Dini Programlar', color: '#14B8A6' },
      { start: '14:00', end: '15:30', title: 'Aziz İstanbul', sub: 'Eyüp Külliyesi ve Tarih', cat: 'Kültürel Programlar', color: '#F59E0B' },
      { start: '16:00', end: '17:30', title: 'Ulu Cami', sub: 'Safranbolu & Anadolu Mimarisi', cat: 'Kültürel Programlar', color: '#F59E0B' },
      { start: '18:00', end: '19:30', title: multilingualSlot[d].title, sub: `${multilingualSlot[d].sub} (Akşam Kuşağı)`, cat: 'Avrupa & Çok Dilli', color: '#6366F1' },
      { start: '20:00', end: '21:30', title: 'Çerçeve', sub: 'Güncel Fikir & Kültür', cat: 'Kültürel Programlar', color: '#F59E0B' },
      { start: '21:30', end: '23:00', title: 'Hasbihal', sub: 'Prof. Dr. Dilaver Selvi • Fütüvvet Ahlakı', cat: 'Dini Programlar', color: '#14B8A6' },
      { start: '23:00', end: '00:00', title: "Menzil'de Bir Sultan", sub: 'Belgesel Kuşağı', cat: 'Belgeseller', color: '#EAB308' },
    ];
    for (const s of slots) {
      wayScheduleEntries.push({
        id: `way-sch-${wIdx++}`,
        channelId: 'way',
        dayIndex: d,
        dayName: wayDayNames[d],
        dateStr: wayDates[d],
        startTime: s.start,
        endTime: s.end,
        title: s.title,
        subtitle: s.sub,
        categoryName: s.cat,
        color: s.color,
      });
    }
  }

  const sharedSisterBrands = [
    { id: 'sb-1', name: 'Semerkand Radyo', url: 'https://semerkandradyo.com.tr', logo: '/assets/brand/semerkandradyo.png' },
    { id: 'sb-2', name: 'Semerkand Dergisi', url: 'https://semerkanddergisi.com', logo: '/assets/brand/semerkand.png' },
    { id: 'sb-3', name: 'Semerkand Aile', url: 'https://semerkandaile.com', logo: '/assets/brand/aile.png' },
    { id: 'sb-4', name: 'Mostar', url: 'https://mostar.com.tr', logo: '/assets/brand/mostar.png' },
    { id: 'sb-5', name: 'Genç Okur', url: 'https://gencokur.com.tr', logo: '/assets/brand/gencokur.png' },
  ];

  const channels = {
    hd: {
      id: 'hd',
      name: 'SEMERKAND HD',
      shortName: 'Semerkand HD',
      tagline: 'Kalbe doğru, kalpten "doğru"',
      description: 'Kültür, medeniyet, aile ve maneviyat eksenli 7/24 yüksek çözünürlüklü yayın.',
      logo: '/assets/brand/semerkand-hd-animated.webp',
      logoHorizontal: '/assets/brand/logo-h.png',
      theme: 'hd',
      liveSourceType: 'youtube',
      liveYoutubeUrl: '',
      liveStreamUrl: 'http://172.30.6.241/hls/HD/playlist.m3u8',
      liveBackupUrl: 'http://176.236.251.241/hls/HD/playlist.m3u8',
      liveTitle: 'Semerkand HD Canlı Yayın',
      liveSubtitle: 'Türksat 5B • 11425 V 30000 FEC 2/3 • TV+ 209 • Tivibu 67',
      livePoster: '/assets/sliders/semerkand-registan.jpg',
      isLiveActive: true,
      useRelay: true,
      scheduleWeekTitle: hdWeekTitle,
      contact: {
        address: 'Eyüp Sultan Mah. Esma Sk. No:7/A 34885 Samandıra, Sancaktepe - İSTANBUL / TÜRKİYE',
        phone: '+90 216 564 25 00',
        email: 'izleyicitemsilcisi@semerkand.tv',
        kep: 'semerkandtv@hs03.kep.tr',
        mapEmbedUrl:
          'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3011.7978122612735!2d29.223855315704814!3d40.98590797930311!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x14cacfdea845b907%3A0x8370455a791146bc!2sSemerkand+Tv!5e0!3m2!1str!2str!4v1475271460710',
      },
      footer: {
        copyrightText: '© Copyright 2026 Tüm Hakları Saklıdır',
        aboutLinks: [
          { id: 'hd-fl-1', label: 'Semerkand Yayın Grubu', url: 'https://semerkand.com', isExternal: true },
          { id: 'hd-fl-2', label: 'İzleyici Temsilcisi', url: '/hd/izleyici-temsilcisi', isExternal: false },
          { id: 'hd-fl-3', label: 'Hukuki Şartlar ve Gizlilik', url: '/hd/sayfa/hukuki-sartlar-gizlilik', isExternal: false },
          { id: 'hd-fl-4', label: 'Künye', url: '/hd/sayfa/kunye', isExternal: false },
          { id: 'hd-fl-5', label: 'Reklam', url: '/hd/sayfa/reklam', isExternal: false },
          { id: 'hd-fl-6', label: 'Bize Ulaşın', url: '/hd/iletisim', isExternal: false },
        ],
        frequencies: [
          {
            id: 'hd-fr-1',
            platform: 'TV+',
            channelNo: '209. KANAL',
            details: 'Turkcell TV+ HD Platformu',
            image: '/assets/brand/frequencies_turkcellplus.png',
            active: true,
          },
          {
            id: 'hd-fr-2',
            platform: 'Tivibu',
            channelNo: '67. KANAL',
            details: 'Türk Telekom Tivibu HD',
            image: '/assets/brand/frequencies_tivibu.png',
            active: true,
          },
          {
            id: 'hd-fr-3',
            platform: 'TÜRKSAT',
            channelNo: 'T5B • XPN 09',
            details: 'Frekans: 11425 • Polarizasyon: Vertical • Sembol: 30000 • FEC: 2/3',
            image: '/assets/brand/frequencies_turksat.png',
            active: true,
          },
        ],
        sisterBrands: sharedSisterBrands,
        socialLinks: [
          { id: 'hd-soc-1', platform: 'facebook', label: 'Facebook', url: 'https://facebook.com/semerkandtelevizyonu' },
          { id: 'hd-soc-2', platform: 'twitter', label: 'X (Twitter)', url: 'https://x.com/tvsemerkand' },
          { id: 'hd-soc-3', platform: 'youtube', label: 'YouTube', url: 'https://youtube.com/@semerkandtv' },
          { id: 'hd-soc-4', platform: 'instagram', label: 'Instagram', url: 'https://instagram.com/semerkandtv' },
        ],
      },
    },
    way: {
      id: 'way',
      name: 'SEMERKAND WAY',
      shortName: 'Semerkand Way',
      tagline: 'Gönüller Arası Uluslararası Yayın Köprüsü',
      description: 'Avrupa ve dünya izleyicileri için çok dilli sohbetler, belgeseller ve kültür yayınları.',
      logo: '/assets/brand/semerkand-way-animated.webp',
      logoHorizontal: '/assets/brand/semerkandway.png',
      theme: 'way',
      liveSourceType: 'youtube',
      liveYoutubeUrl: '',
      liveStreamUrl: 'http://172.30.6.243/hls/way/playlist.m3u8',
      liveBackupUrl: 'http://176.236.251.243/hls/HD/playlist.m3u8',
      liveTitle: 'Semerkand Way Canlı Yayın',
      liveSubtitle: 'Türksat 5B • 11425 V 30000 FEC 2/3 • Avrupa & Uluslararası Kuşak',
      livePoster: '/assets/sliders/aziz-istanbul.png',
      isLiveActive: true,
      useRelay: true,
      scheduleWeekTitle: '2-8 KASIM 2026 • 44. HAFTA',
      contact: {
        address: 'Eyüp Sultan Mah. Esma Sok. No:7/A 34885 Samandıra, Sancaktepe - İSTANBUL / TÜRKİYE',
        phone: '+90 216 564 25 15',
        email: 'bilgi@semerkand.tv',
        kep: 'semerkandavrupatv@hs03.kep.tr',
        mapEmbedUrl:
          'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3011.7978122612735!2d29.223855315704814!3d40.98590797930311!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x14cacfdea845b907%3A0x8370455a791146bc!2sSemerkand+Tv!5e0!3m2!1str!2str!4v1475271460710',
      },
      footer: {
        copyrightText: '© Copyright 2026 Semerkand Avrupa Radyo ve Televizyon A.Ş.',
        aboutLinks: [
          { id: 'way-fl-1', label: 'Semerkand Yayın Grubu', url: 'https://semerkand.com', isExternal: true },
          { id: 'way-fl-2', label: 'İzleyici Temsilcisi', url: '/way/izleyici-temsilcisi', isExternal: false },
          { id: 'way-fl-3', label: 'Hukuki Şartlar ve Gizlilik', url: '/way/sayfa/hukuki-sartlar-gizlilik', isExternal: false },
          { id: 'way-fl-4', label: 'Semerkand Way Künye', url: '/way/sayfa/kunye', isExternal: false },
          { id: 'way-fl-5', label: 'Reklam', url: '/way/sayfa/reklam', isExternal: false },
          { id: 'way-fl-6', label: 'Bize Ulaşın', url: '/way/iletisim', isExternal: false },
        ],
        frequencies: [
          {
            id: 'way-fr-1',
            platform: 'TÜRKSAT',
            channelNo: 'T5B • XPN 09',
            details: 'Frekans: 11425 • Polarizasyon: Vertical • Sembol: 30000 • FEC: 2/3',
            image: '/assets/brand/frequencies_turksat.png',
            active: true,
          },
          {
            id: 'way-fr-2',
            platform: 'AVRUPA UYDU',
            channelNo: 'SEMERKAND WAY HD',
            details: 'Avrupa ve Uluslararası Kesintisiz Uydu Yayını',
            image: '',
            active: true,
          },
        ],
        sisterBrands: sharedSisterBrands,
        socialLinks: [
          { id: 'way-soc-1', platform: 'facebook', label: 'Facebook', url: 'https://facebook.com/semerkandtelevizyonu' },
          { id: 'way-soc-2', platform: 'twitter', label: 'X (Twitter)', url: 'https://x.com/tvsemerkand' },
          { id: 'way-soc-3', platform: 'youtube', label: 'YouTube', url: 'https://youtube.com/@semerkandtv' },
        ],
      },
    },
  };

  const sliders = [
    {
      id: 'sl-hd-1',
      channelId: 'hd',
      title: 'Aziz İstanbul',
      subtitle: 'Medeniyetimizin kalbi İstanbul’un asırlık külliyeleri, camileri ve manevi mirası.',
      badge: 'KÜLTÜR & BELGESEL',
      imageUrl: '/assets/sliders/aziz-istanbul.png',
      linkUrl: '/hd/program/aziz-istanbul',
      buttonText: 'Programı İncele',
      order: 1,
      active: true,
    },
    {
      id: 'sl-hd-2',
      channelId: 'hd',
      title: 'Semerkand Sohbetleri',
      subtitle: 'Gönül dünyamızı aydınlatan sohbetler, yeni bölümleriyle Semerkand HD ekranlarında.',
      badge: 'YENİ BÖLÜMLER',
      imageUrl: '/assets/sliders/semerkand-registan.jpg',
      linkUrl: '/hd/program/semerkand-sohbetleri',
      buttonText: 'Bölümleri İzle',
      order: 2,
      active: true,
    },
    {
      id: 'sl-hd-3',
      channelId: 'hd',
      title: 'Hasbihal',
      subtitle: 'Fatih Yasin Demiral ve değerli konuklarıyla hayata, ahlaka ve hikmete dair derin sohbetler.',
      badge: 'ÖNE ÇIKAN',
      imageUrl: '/assets/programs/hasbihal.png',
      linkUrl: '/hd/program/hasbihal',
      buttonText: 'Hemen İzle',
      order: 3,
      active: true,
    },
    {
      id: 'sl-way-1',
      channelId: 'way',
      title: 'Auf Ein Wort • Almanca Sohbet',
      subtitle: 'Avrupa’daki izleyicilerimiz için Almanca, Arapça, Boşnakça, Kürtçe ve Rusça sohbet kuşağı.',
      badge: 'ÇOK DİLLİ YAYIN',
      imageUrl: '/assets/programs/almanca-sohbet.jpg',
      linkUrl: '/way/program/auf-ein-wort',
      buttonText: 'Bölümleri Keşfet',
      order: 1,
      active: true,
    },
    {
      id: 'sl-way-2',
      channelId: 'way',
      title: "Menzil'de Bir Sultan",
      subtitle: 'Seyyid Muhammed Raşid (k.s) hazretlerinin örnek hayatından kesitler sunan özel belgesel.',
      badge: 'ÖZEL BELGESEL',
      imageUrl: '/assets/programs/menzilde-bir-sultan.png',
      linkUrl: '/way/program/menzilde-bir-sultan',
      buttonText: 'Belgeseli İzle',
      order: 2,
      active: true,
    },
    {
      id: 'sl-way-3',
      channelId: 'way',
      title: 'Ulu Cami',
      subtitle: 'Anadolu ve İslam coğrafyasının asırlık mabedlerinin mimari ve manevi hikayesi.',
      badge: 'BELGESEL',
      imageUrl: '/assets/programs/ulu-cami.png',
      linkUrl: '/way/program/ulu-cami',
      buttonText: 'İzle',
      order: 3,
      active: true,
    },
  ];

  const categories = [
    // Semerkand HD
    { id: 'cat-hd-1', channelId: 'hd', name: 'Dini Programlar', slug: 'dini-programlar', color: '#0F9EA8', description: 'Sohbetler, tefsir, ilmihal ve irfan dersleri.', order: 1, active: true, showInFooter: true },
    { id: 'cat-hd-2', channelId: 'hd', name: 'Kültürel Programlar', slug: 'kulturel-programlar', color: '#F59E0B', description: 'Tarih, medeniyet, şehir ve sanat belgeselleri.', order: 2, active: true, showInFooter: true },
    { id: 'cat-hd-3', channelId: 'hd', name: 'Kadın Kuşağı', slug: 'kadin-kusagi', color: '#EC4899', description: 'Aile, eğitim, ev ve manevi hayat üzerine programlar.', order: 3, active: true, showInFooter: true },
    { id: 'cat-hd-4', channelId: 'hd', name: 'Çocuk Kuşağı', slug: 'cocuk-kusagi', color: '#10B981', description: 'Çocuklar için eğitici, değerler odaklı neşeli yapımlar.', order: 4, active: true, showInFooter: true },
    // Semerkand Way
    { id: 'cat-way-1', channelId: 'way', name: 'Avrupa & Çok Dilli', slug: 'avrupa-cok-dilli', color: '#6366F1', description: 'Almanca, Arapça, Kürtçe, Boşnakça ve Rusça sohbetler.', order: 1, active: true, showInFooter: true },
    { id: 'cat-way-2', channelId: 'way', name: 'Dini Programlar', slug: 'dini-programlar', color: '#14B8A6', description: 'Siyer, tasavvuf ve gönül sohbetleri.', order: 2, active: true, showInFooter: true },
    { id: 'cat-way-3', channelId: 'way', name: 'Belgeseller', slug: 'belgeseller', color: '#EAB308', description: 'Anadolu’dan dünyaya tarih ve medeniyet belgeselleri.', order: 3, active: true, showInFooter: true },
    { id: 'cat-way-4', channelId: 'way', name: 'Kadın & Aile', slug: 'kadin-aile', color: '#EC4899', description: 'Aile bağlarını güçlendiren programlar.', order: 4, active: true, showInFooter: true },
  ];

  const programs = [
    // Semerkand HD Programs
    {
      id: 'prg-hd-1',
      channelId: 'hd',
      categoryId: 'cat-hd-1',
      name: 'Semerkand Sohbetleri',
      slug: 'semerkand-sohbetleri',
      slogan: 'Gönülden gönüle irfan buluşmaları',
      presenter: 'Semerkand Hocaları',
      description: 'Türkiye’nin dört bir yanından gerçekleştirdiğimiz sohbetlerle Kur’an ve Sünnet ışığında kalbi dirilten hakikatler Semerkand Sohbetleri’nde.',
      coverImage: '/assets/programs/semerkand-sohbetleri.png',
      bannerImage: '/assets/programs/semerkand-sohbetleri.png',
      broadcastDay: 'Pazartesi • 10:00 & Salı • 18:00',
      featured: true,
      active: true,
    },
    {
      id: 'prg-hd-2',
      channelId: 'hd',
      categoryId: 'cat-hd-1',
      name: 'Hasbihal',
      slug: 'hasbihal',
      slogan: 'Hayata ve ahlaka dair samimi sohbet',
      presenter: 'Fatih Yasin Demiral',
      description: 'Fatih Yasin Demiral’ın sunumuyla Prof. Dr. Dilaver Selvi ve değerli konukların katılımıyla fütüvvet ahlakı, ticaret adabı ve kulluk bilinci ele alınıyor.',
      coverImage: '/assets/programs/hasbihal.png',
      bannerImage: '/assets/programs/hasbihal.png',
      broadcastDay: 'Pazartesi • 21:00',
      featured: true,
      active: true,
    },
    {
      id: 'prg-hd-3',
      channelId: 'hd',
      categoryId: 'cat-hd-2',
      name: 'Aziz İstanbul',
      slug: 'aziz-istanbul',
      slogan: 'Bir şehirden fazlası, bir medeniyet mirası',
      presenter: 'Kültür & Belgesel Ekibi',
      description: 'Eyüp Sultan Külliyesi’nden Süleymaniye’ye, İstanbul’un manevi mimarlarını ve asırlık eserlerini adım adım keşfediyoruz.',
      coverImage: '/assets/programs/aziz-istanbul-card.png',
      bannerImage: '/assets/sliders/aziz-istanbul.png',
      broadcastDay: 'Pazartesi • 13:00 & Salı • 23:00',
      featured: true,
      active: true,
    },
    {
      id: 'prg-hd-4',
      channelId: 'hd',
      categoryId: 'cat-hd-2',
      name: 'Beş Vakit Bir Şehir',
      slug: 'bes-vakit-bir-sehir',
      slogan: 'Her vakitte Anadolu’nun bir başka rengi',
      presenter: 'Gezi & Kültür Ekibi',
      description: 'Çanakkale’den Eskişehir’e, sabah ezanından yatsıya bir şehrin gündelik hayatını, esnafını, camilerini ve sıcak insan hikayelerini ekrana taşıyoruz.',
      coverImage: '/assets/programs/bes-vakit-bir-sehir.png',
      bannerImage: '/assets/programs/bes-vakit-bir-sehir.png',
      broadcastDay: 'Pazartesi • 20:00',
      featured: true,
      active: true,
    },
    {
      id: 'prg-hd-5',
      channelId: 'hd',
      categoryId: 'cat-hd-2',
      name: 'Çerçeve',
      slug: 'cerceve',
      slogan: 'Gündeme hikmet penceresinden bakış',
      presenter: 'Mustafa Yıldız',
      description: 'Mustafa Yıldız’ın moderatörlüğünde akademisyenler ve uzman konuklarla insan, anlam, çağdaş sorunlar ve değerlerimiz masaya yatırılıyor.',
      coverImage: '/assets/programs/cerceve.png',
      bannerImage: '/assets/programs/cerceve.png',
      broadcastDay: 'Salı & Cuma • 02:30',
      featured: true,
      active: true,
    },
    {
      id: 'prg-hd-6',
      channelId: 'hd',
      categoryId: 'cat-hd-1',
      name: 'Hâcegân Sohbetleri',
      slug: 'hacegan-sohbetleri',
      slogan: 'Sadat-ı Kiram’ın izinde gönül yolculuğu',
      presenter: 'Hakan Öner • Yusuf Erbaş',
      description: 'Tasavvuf büyüklerinin hikmetli sözleri, edep ve muhabbet iklimi Hâcegân Sohbetleri ile evlerinize konuk oluyor.',
      coverImage: '/assets/programs/hacegan.png',
      bannerImage: '/assets/programs/hacegan.png',
      broadcastDay: 'Pazartesi • 23:00',
      featured: true,
      active: true,
    },
    {
      id: 'prg-hd-7',
      channelId: 'hd',
      categoryId: 'cat-hd-3',
      name: 'Saliha Hanımlar',
      slug: 'saliha-hanimlar',
      slogan: 'Asr-ı Saadet’ten günümüze örnek hanımlar',
      presenter: 'Aile & Eğitim Kuşağı',
      description: 'İslam tarihinin örnek hanım şahsiyetlerinin hayatlarından günümüz ailesine ışık tutan dersler ve değerlendirmeler.',
      coverImage: '/assets/programs/saliha-hanimlar.jpg',
      bannerImage: '/assets/programs/saliha-hanimlar.jpg',
      broadcastDay: 'Hafta İçi • 11:30',
      featured: false,
      active: true,
    },
    {
      id: 'prg-hd-8',
      channelId: 'hd',
      categoryId: 'cat-hd-1',
      name: 'İlim Dersleri - Tecvid',
      slug: 'ilim-dersleri-tecvid',
      slogan: 'Kur’an-ı Kerim’i usulüne uygun okuma dersleri',
      presenter: 'İlim Heyeti',
      description: 'Tecvid kaideleri, mahreçler ve uygulamalı Kur’an tilaveti dersleriyle adım adım güzel okuyuş eğitimi.',
      coverImage: '/assets/programs/ilim-dersleri.jpg',
      bannerImage: '/assets/programs/ilim-dersleri.jpg',
      broadcastDay: 'Her Gün • 00:00 & 13:30',
      featured: false,
      active: true,
    },

    // Semerkand Way Programs
    {
      id: 'prg-way-1',
      channelId: 'way',
      categoryId: 'cat-way-1',
      name: 'Auf Ein Wort (Almanca Sohbet)',
      slug: 'auf-ein-wort',
      slogan: 'Avrupa’daki gönüllere Almanca hitap',
      presenter: 'Avrupa Yayın Ekibi',
      description: 'Almanca konuşan izleyicilerimiz için temel İslami değerler, aile huzuru, gençlik ve maneviyat üzerine hazırlanan özel sohbet programı.',
      coverImage: '/assets/programs/almanca-sohbet.jpg',
      bannerImage: '/assets/programs/almanca-sohbet.jpg',
      broadcastDay: 'Pazartesi • 03:30 & 18:00',
      featured: true,
      active: true,
    },
    {
      id: 'prg-way-2',
      channelId: 'way',
      categoryId: 'cat-way-2',
      name: 'Son İnci',
      slug: 'son-inci',
      slogan: 'Âlemlere rahmet Peygamberimizin örnek hayatı',
      presenter: 'Siyer Araştırma Ekibi',
      description: 'Peygamber Efendimiz (s.a.v.)’in kutlu hayatından hikmetler, sahabe hatıraları ve günümüze yansıyan mesajlar.',
      coverImage: '/assets/programs/son-inci.jpg',
      bannerImage: '/assets/programs/son-inci.jpg',
      broadcastDay: 'Her Gün • 02:30',
      featured: true,
      active: true,
    },
    {
      id: 'prg-way-3',
      channelId: 'way',
      categoryId: 'cat-way-3',
      name: 'Ulu Cami',
      slug: 'ulu-cami',
      slogan: 'Taşa nakşedilen iman ve estetik',
      presenter: 'Belgesel Yapım',
      description: 'Bursa’dan Safranbolu’ya, Diyarbakır’dan Sivas’a Anadolu’nun asırlık Ulu Camilerinin mimari zarafeti ve manevi iklimi.',
      coverImage: '/assets/programs/ulu-cami.png',
      bannerImage: '/assets/programs/ulu-cami.png',
      broadcastDay: 'Her Gün • 16:00',
      featured: true,
      active: true,
    },
    {
      id: 'prg-way-4',
      channelId: 'way',
      categoryId: 'cat-way-3',
      name: "Menzil'de Bir Sultan",
      slug: 'menzilde-bir-sultan',
      slogan: 'Seyyid Muhammed Raşid (k.s) Özel Belgeseli',
      presenter: 'Semerkand Belgesel',
      description: 'Gönül dünyamızın müstesna rehberlerinden Seyyid Muhammed Raşid (k.s) hazretlerinin hayatı, hizmetleri ve hatıraları.',
      coverImage: '/assets/programs/menzilde-bir-sultan.png',
      bannerImage: '/assets/programs/menzilde-bir-sultan.png',
      broadcastDay: 'Her Gün • 23:00',
      featured: true,
      active: true,
    },
    {
      id: 'prg-way-5',
      channelId: 'way',
      categoryId: 'cat-way-4',
      name: 'Saliha Hanımlar',
      slug: 'saliha-hanimlar-way',
      slogan: 'Aileye huzur, kalbe sükunet',
      presenter: 'Semerkand Way Aile',
      description: 'Avrupa ve Türkiye’de yaşayan ailelerimiz için değerler eğitimi ve örnek hanım sahabelerin hayatları.',
      coverImage: '/assets/programs/saliha-hanimlar.jpg',
      bannerImage: '/assets/programs/saliha-hanimlar.jpg',
      broadcastDay: 'Her Gün • 10:00',
      featured: true,
      active: true,
    },
    {
      id: 'prg-way-6',
      channelId: 'way',
      categoryId: 'cat-way-2',
      name: 'Çerçeve Avrupa',
      slug: 'cerceve-avrupa',
      slogan: 'Kültür, kimlik ve gelecek perspektifi',
      presenter: 'Mustafa Yıldız',
      description: 'Modern dünyada insanın anlam arayışı, dijital çağda aile ve kültürel miras üzerine derinlikli sohbetler.',
      coverImage: '/assets/programs/cerceve-way.jpg',
      bannerImage: '/assets/programs/cerceve-way.jpg',
      broadcastDay: 'Her Gün • 20:00',
      featured: true,
      active: true,
    },
  ];

  // Use clean open sample MP4/HLS streams so every episode plays immediately inside our custom gesture media player!
  const sampleVideo1 = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4';
  const sampleVideo2 = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4';
  const sampleVideo3 = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4';

  const episodes = [
    // HD episodes
    {
      id: 'ep-hd-1',
      channelId: 'hd',
      programId: 'prg-hd-1',
      episodeNo: 121,
      title: '121. Bölüm • Sadreddin Koç - Gebze Merkez Vakfı',
      description: 'Muhabbet, sadakat ve kulluk bilinci üzerine Gebze Merkez Vakfı’ndan kalplere dokunan özel sohbet.',
      videoUrl: sampleVideo1,
      thumbnailUrl: '/assets/programs/semerkand-sohbetleri.png',
      duration: '52:10',
      publishedAt: '2026-11-05',
      views: 18420,
      isSuggested: true,
      isPopular: true,
    },
    {
      id: 'ep-hd-2',
      channelId: 'hd',
      programId: 'prg-hd-1',
      episodeNo: 120,
      title: '120. Bölüm • Musa Hamut - Zümrütevler Vakfı',
      description: 'İhlas ve istikamet üzerine Zümrütevler Vakfı sohbeti.',
      videoUrl: sampleVideo2,
      thumbnailUrl: '/assets/programs/semerkand-sohbetleri.png',
      duration: '48:35',
      publishedAt: '2026-11-02',
      views: 14210,
      isSuggested: false,
      isPopular: true,
    },
    {
      id: 'ep-hd-3',
      channelId: 'hd',
      programId: 'prg-hd-2',
      episodeNo: 74,
      title: '74. Bölüm • Prof. Dr. Dilaver Selvi - Fütüvvet Ahlakı',
      description: 'Fatih Yasin Demiral’ın konuğu Prof. Dr. Dilaver Selvi ile diğergamlık, cömertlik ve fütüvvet ahlakı.',
      videoUrl: sampleVideo2,
      thumbnailUrl: '/assets/programs/hasbihal.png',
      duration: '58:20',
      publishedAt: '2026-11-04',
      views: 24910,
      isSuggested: true,
      isPopular: true,
    },
    {
      id: 'ep-hd-4',
      channelId: 'hd',
      programId: 'prg-hd-3',
      episodeNo: 33,
      title: '33. Bölüm • Eyüp Sultan Külliyesi',
      description: 'İstanbul’un manevi kapısı Eyüp Sultan Külliyesi’nin tarihi, mimarisi ve asırlık geleneği.',
      videoUrl: sampleVideo1,
      thumbnailUrl: '/assets/programs/aziz-istanbul-card.png',
      duration: '29:45',
      publishedAt: '2026-11-02',
      views: 31200,
      isSuggested: true,
      isPopular: true,
    },
    {
      id: 'ep-hd-5',
      channelId: 'hd',
      programId: 'prg-hd-4',
      episodeNo: 9,
      title: '9. Bölüm • Eskişehir',
      description: 'Sabah namazıyla başlayan yolculukta Eskişehir’in tarihi Odunpazarı sokakları ve gönül insanları.',
      videoUrl: sampleVideo3,
      thumbnailUrl: '/assets/programs/bes-vakit-bir-sehir.png',
      duration: '46:00',
      publishedAt: '2026-11-02',
      views: 16890,
      isSuggested: true,
      isPopular: false,
    },
    {
      id: 'ep-hd-6',
      channelId: 'hd',
      programId: 'prg-hd-5',
      episodeNo: 123,
      title: '123. Bölüm • Prof. Dr. Ahmet Dağ - İnsanın ve Anlamın İnşası',
      description: 'Teknoloji çağında insanın varoluşsal anlam arayışı ve değerler dünyası.',
      videoUrl: sampleVideo2,
      thumbnailUrl: '/assets/programs/cerceve.png',
      duration: '54:15',
      publishedAt: '2026-11-03',
      views: 19340,
      isSuggested: false,
      isPopular: true,
    },
    {
      id: 'ep-hd-7',
      channelId: 'hd',
      programId: 'prg-hd-6',
      episodeNo: 34,
      title: '34. Bölüm • Hakan Öner - Aydın',
      description: 'Hâcegân yolunun edep ilkeleri ve muhabbet iklimi üzerine sohbet.',
      videoUrl: sampleVideo1,
      thumbnailUrl: '/assets/programs/hacegan.png',
      duration: '49:50',
      publishedAt: '2026-11-02',
      views: 12650,
      isSuggested: false,
      isPopular: false,
    },
    // WAY episodes
    {
      id: 'ep-way-1',
      channelId: 'way',
      programId: 'prg-way-1',
      episodeNo: 42,
      title: '42. Bölüm • Der Wert der Zeit (Zamanın Kıymeti)',
      description: 'Almanca sohbet kuşağında vaktin bereketi, ailede huzur ve gençliğe rehberlik.',
      videoUrl: sampleVideo1,
      thumbnailUrl: '/assets/programs/almanca-sohbet.jpg',
      duration: '44:10',
      publishedAt: '2026-11-02',
      views: 11240,
      isSuggested: true,
      isPopular: true,
    },
    {
      id: 'ep-way-2',
      channelId: 'way',
      programId: 'prg-way-2',
      episodeNo: 3,
      title: '3. Bölüm • Rahmet ve Merhamet Elçisi',
      description: 'Peygamber Efendimiz’in (s.a.v.) aile içi nezaketi ve insanlığa örnek ahlakı.',
      videoUrl: sampleVideo2,
      thumbnailUrl: '/assets/programs/son-inci.jpg',
      duration: '38:20',
      publishedAt: '2026-11-04',
      views: 15820,
      isSuggested: true,
      isPopular: true,
    },
    {
      id: 'ep-way-3',
      channelId: 'way',
      programId: 'prg-way-3',
      episodeNo: 6,
      title: '6. Bölüm • Safranbolu Ulu Camileri',
      description: 'Tarihi Safranbolu’da ahşap ve taş işçiliğinin şaheseri camilerin hikayesi.',
      videoUrl: sampleVideo1,
      thumbnailUrl: '/assets/programs/ulu-cami.png',
      duration: '32:00',
      publishedAt: '2026-11-03',
      views: 19400,
      isSuggested: true,
      isPopular: true,
    },
    {
      id: 'ep-way-4',
      channelId: 'way',
      programId: 'prg-way-4',
      episodeNo: 1,
      title: 'Özel Belgesel • Seyyid Muhammed Raşid (k.s)',
      description: 'Menzil’de Bir Sultan belgeselinin tam bölümü.',
      videoUrl: sampleVideo3,
      thumbnailUrl: '/assets/programs/menzilde-bir-sultan.png',
      duration: '64:15',
      publishedAt: '2026-11-01',
      views: 42150,
      isSuggested: true,
      isPopular: true,
    },
    {
      id: 'ep-way-5',
      channelId: 'way',
      programId: 'prg-way-5',
      episodeNo: 18,
      title: '18. Bölüm • Hz. Hatice (r.a.) ve Sadakat',
      description: 'Örnek hanım şahsiyetlerden günümüz aile hayatına rehber ilkeler.',
      videoUrl: sampleVideo2,
      thumbnailUrl: '/assets/programs/saliha-hanimlar.jpg',
      duration: '41:30',
      publishedAt: '2026-11-05',
      views: 13780,
      isSuggested: false,
      isPopular: true,
    },
  ];

  const pages = [
    {
      id: 'pg-hd-kunye',
      channelId: 'hd',
      slug: 'kunye',
      title: 'Semerkand HD Künye',
      content: `<h3>Kurumsal Yayın Bilgileri</h3>
<p><strong>Şirket Ünvanı:</strong> SEMERKAND RADYO VE TELEVİZYON YAYINCILIK A.Ş.</p>
<p><strong>Logo / Çağrı İşareti:</strong> SEMERKAND HD</p>
<p><strong>Yayın Ortamı:</strong> Uydu (Türksat 5B), TV+ (209. Kanal), Tivibu (67. Kanal) ve İnternet</p>
<p><strong>Yayın Türü:</strong> Tematik (Kültür, Aile, Eğitim ve Maneviyat)</p>
<p><strong>Yazışma Adresi:</strong> Eyüp Sultan Mah. Esma Sk. No:7/A 34885 Samandıra, Sancaktepe - İSTANBUL / TÜRKİYE</p>
<p><strong>Telefon:</strong> +90 216 564 25 00</p>
<p><strong>E-Posta:</strong> izleyicitemsilcisi@semerkand.tv</p>
<p><strong>Frekans Bilgileri:</strong> Uydu: Türksat 5B | XPN: 09 | Frekans: 11425 | Polarizasyon: Vertical | Sembol Oranı: 30000 | FEC: 2/3</p>`,
    },
    {
      id: 'pg-hd-hukuki',
      channelId: 'hd',
      slug: 'hukuki-sartlar-gizlilik',
      title: 'Hukuki Şartlar ve Gizlilik Politikası',
      content: `<h3>Gizlilik ve Kişisel Verilerin Korunması (KVKK)</h3>
<p>Semerkand HD resmi web portalını ziyaret eden kullanıcılarımızın gizliliği bizim için esastır. Bu sitede yer alan tüm yayın, görsel, video ve yazılı içerikler telif hakları kapsamında korunmaktadır.</p>
<p>İletişim ve İzleyici Temsilcisi formları üzerinden paylaştığınız bilgiler yalnızca talebinizin değerlendirilmesi ve size dönüş yapılması amacıyla 6698 sayılı KVKK hükümlerine uygun olarak işlenir.</p>`,
    },
    {
      id: 'pg-hd-reklam',
      channelId: 'hd',
      slug: 'reklam',
      title: 'Reklam ve Sponsorluk',
      content: `<h3>Semerkand HD Reklam & Sponsorluk</h3>
<p>Aile dostu, güvenilir ve yüksek izlenme oranına sahip Semerkand HD ekranlarında markanızı milyonlarca izleyici ile buluşturabilirsiniz.</p>
<p><strong>Reklam İletişim:</strong> +90 216 564 25 00 • muhasebe@semerkand.tv</p>`,
    },
    {
      id: 'pg-way-kunye',
      channelId: 'way',
      slug: 'kunye',
      title: 'Semerkand Way Künye',
      content: `<h3>Semerkand Way Kurumsal Künye</h3>
<p><strong>Şirket Ünvanı:</strong> SEMERKAND AVRUPA RADYO VE TELEVİZYON A.Ş.</p>
<p><strong>Logo / Çağrı İşareti:</strong> SEMERKAND WAY</p>
<p><strong>Yayın Ortamı:</strong> Uydu Ortamı (Türksat 5B) ve Uluslararası Dijital Platformlar</p>
<p><strong>Yayın Türü:</strong> Tematik / Çok Dilli Kültür ve İrfan Kanalı</p>
<p><strong>Yazışma Adresi:</strong> Eyüp Sultan Mah. Esma Sok. No:7/A 34885 Samandıra, Sancaktepe - İSTANBUL / TÜRKİYE</p>
<p><strong>Telefon:</strong> +90 216 564 25 15 / +90 216 564 25 00</p>
<p><strong>İnternet Adresi:</strong> www.semerkandway.com</p>
<p><strong>E-Posta:</strong> bilgi@semerkand.tv</p>
<p><strong>KEP Adresi:</strong> semerkandavrupatv@hs03.kep.tr</p>`,
    },
    {
      id: 'pg-way-hukuki',
      channelId: 'way',
      slug: 'hukuki-sartlar-gizlilik',
      title: 'Hukuki Şartlar ve Gizlilik',
      content: `<h3>Semerkand Way Gizlilik ve Kullanım Koşulları</h3>
<p>Semerkand Avrupa Radyo ve Televizyon A.Ş. tarafından sunulan dijital yayın ve içerik hizmetlerinde kullanıcı verileri gizlilik ilkeleri ve ilgili mevzuat çerçevesinde korunmaktadır.</p>`,
    },
    {
      id: 'pg-way-reklam',
      channelId: 'way',
      slug: 'reklam',
      title: 'Reklam ve İş Birliği',
      content: `<h3>Semerkand Way Reklam & Uluslararası Sponsorluk</h3>
<p>Avrupa ve Türkiye’deki geniş izleyici kitlemize ulaşmak için reklam ve program sponsorluğu seçeneklerimiz hakkında bizimle iletişime geçebilirsiniz.</p>
<p><strong>İletişim:</strong> bilgi@semerkand.tv • +90 216 564 25 15</p>`,
    },
  ];

  return {
    portalLanding: getDefaultPortalLanding(),
    channels,
    sliders,
    categories,
    programs,
    episodes,
    schedules: [...hdScheduleEntries, ...wayScheduleEntries],
    pages,
    messages: [
      {
        id: 'msg-1',
        channelId: 'hd',
        type: 'audience',
        fullName: 'Ahmet Yılmaz',
        email: 'ahmet.yilmaz@example.com',
        phone: '(532) 555 01 23',
        gender: 'male',
        wantsResponse: true,
        message: 'Yeni yayın dönemindeki Hasbihal ve Beş Vakit Bir Şehir programları çok güzel olmuş, emeği geçenlere teşekkür ederiz.',
        createdAt: '2026-11-04T14:20:00.000Z',
        isRead: false,
      },
      {
        id: 'msg-2',
        channelId: 'way',
        type: 'contact',
        fullName: 'Mehmet Demir',
        email: 'mehmet.demir@example.de',
        phone: '+49 170 555 0192',
        gender: 'male',
        wantsResponse: true,
        message: 'Almanya’dan izliyoruz, Auf Ein Wort Almanca sohbetlerin saatlerini yayın akışında görmek çok faydalı oldu.',
        createdAt: '2026-11-05T09:15:00.000Z',
        isRead: false,
      },
    ],
    users: [
      {
        id: 'usr-admin',
        username: 'admin',
        displayName: 'Muhammed Salih Özer',
        email: 'muhammedsalih.ozer@semerkand.tv',
        phone: '+90 5078237631',
        role: 'superadmin',
        active: true,
        mustChangePassword: false,
        passwordHash: adminPasswordHash,
        tokenVersion: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        lastLoginAt: null,
        lastLoginIp: null,
        lastLoginDevice: null,
      },
    ],
    blockedIps: [],
    securityLogs: [],
  };
}
