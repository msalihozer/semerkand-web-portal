# Semerkand Yayın Portalı (Semerkand HD & Semerkand Way)

Tek çatı altında **Semerkand HD** (`/hd`), **Semerkand Way** (`/way`), çapraz animasyonlu giriş ekranı (`/`) ve çift kanallı yönetim panelini (`/admin`) barındıran bağımsız web uygulaması.

## Çalıştırma

```bash
npm install
npm run build
npm start
```

Geliştirme modu (canlı yenileme):

```bash
npm run dev
```

## Adresler
- **Giriş Ekranı:** `http://localhost:3001/`
- **Semerkand HD:** `http://localhost:3001/hd` (`https://www.semerkandtv.com.tr/`)
- **Semerkand Way:** `http://localhost:3001/way` (`https://www.semerkandway.com/`)
- **Admin Paneli:** `http://localhost:3001/x/admin` (herkese açık arayüzde gizlidir)

> Detaylı canlı sunucu kurulumu (Linux, PM2, Nginx HLS CDN, SSL ve yedekleme) için [KURULUM.md](./KURULUM.md) dosyasına bakın.

## Klasör Yapısı
- `documents/` — Örnek haftalık yayın akışı Excel dosyası (`2-8 KASIM 2026 AKIŞ.xlsx`) ve kaynak 3D animasyonlu `.mov` logo dosyaları.
- `public/assets/brand/` — Dönüştürülmüş şeffaf 3D animasyonlu `.webp` logolar, statik logolar, frekans ve kardeş kuruluş görselleri.
- `server/` — Express REST API, Excel ayrıştırıcı (`excelParser.js`) ve JSON veritabanı katmanı (`db.js`).
- `data/db.json` — Kalıcı uygulama veritabanı.
- `src/` — React + TypeScript + Tailwind CSS arayüz, hareket/kısayol destekli arka plan media player ve Admin CMS.
