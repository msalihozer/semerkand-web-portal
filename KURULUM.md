# Semerkand Yayın Portalı — Kurulum ve Canlıya Alma Rehberi

Bu rehber, **Semerkand HD** (`https://www.semerkandtv.com.tr`) ve **Semerkand Way** (`https://www.semerkandway.com`) yayın portalının canlı sunucuya (Linux/Ubuntu + Nginx + SSL + HLS CDN) ve yerel ortama kurulum adımlarını içerir.

---

## 1. Sistem Gereksinimleri ve Mimari

- **Çalışma Ortamı:** Node.js **v20+ / v22 LTS** (harici SQL/NoSQL veritabanı gerekmez; tüm veriler `data/db.json` dosyasında tutulur).
- **Önerilen Sunucu:** Ubuntu 22.04 / 24.04 LTS, en az 2 vCPU, 2–4 GB RAM (HLS RAM önbelleği için 4 GB+ önerilir).
- **Canlı Yayın Akışı Mimarisi:**
  ```text
  Kiloview E3 (1x çekim)
        │
        ▼
  Node.js Origin-Shield (:3001)  ── RAM Segment Önbelleği + Otomatik Birincil/Yedek Failover
        │
        ▼
  Nginx Edge Cache (:443 HTTPS)  ── 1 GB tmpfs RAM Önbellek + proxy_cache_lock
        │
        ▼
  İzleyiciler (www.semerkandtv.com.tr & www.semerkandway.com)
  ```
- **Tek Uygulama, Çift Domain:** Her iki alan adı da aynı Node.js sunucusuna (`127.0.0.1:3001`) yönlenir. Tüm frontend ve API yolları göreceli (`/api/...`, `/hd`, `/way`, `/x/admin`) çalışır.

---

## 2. DNS Ayarları

Alan adı yönetim panelinizde aşağıdaki `A` kayıtlarını sunucunuzun dış IP adresine yönlendirin:

| Alan Adı | Kayıt Tipi | Hedef |
| --- | --- | --- |
| `semerkandtv.com.tr` | `A` | `<SUNUCU_IP>` |
| `www.semerkandtv.com.tr` | `A` | `<SUNUCU_IP>` |
| `semerkandway.com` | `A` | `<SUNUCU_IP>` |
| `www.semerkandway.com` | `A` | `<SUNUCU_IP>` |

---

## 3. Coolify ile Tek Tıkla Kurulum (Önerilen)

Proje **Coolify** için tam uyumlu çok aşamalı `Dockerfile`, otomatik ilk-açılış veritabanı aktarımı (`/app/bootstrap-data/db.json` → `/app/data/db.json`), `/api/health` sağlık kontrolü ve non-root güvenli çalışma (`docker-entrypoint.sh`) ile hazırdır.

### Coolify Panelinde Yapılacak Ayarlar
1. **New Resource → Application → Git Repository:**
   - **Repository:** `https://github.com/msalihozer/semerkand-web-portal.git` *(Private ise GitHub App / Deploy Key bağlayın)*
   - **Branch:** `main`
   - **Build Pack:** `Dockerfile` *(Nixpacks değil, Dockerfile seçin)*
2. **Configuration → General:**
   - **Domains:**
     ```text
     https://www.semerkandtv.com.tr,https://semerkandtv.com.tr,https://www.semerkandway.com,https://semerkandway.com
     ```
     *(Coolify / Traefik tüm alan adları için Let's Encrypt SSL sertifikalarını otomatik oluşturur.)*
   - **Ports Exposes:** `3001`
3. **Configuration → Storages (Kalıcı Veri — Mutlaka Ekleyin):**
   Yeniden deploy aldığınızda içeriklerinizin, ayarlarınızın ve yüklenen görsellerin silinmemesi için **2 adet Volume Mount** ekleyin:
   | Volume Adı | Destination Path (Container) | Açıklama |
   | --- | --- | --- |
   | `semerkand-data` | `/app/data` | `db.json` ve `.secrets.json` (ilk açılışta otomatik dolar) |
   | `semerkand-uploads` | `/app/public/uploads` | Admin panelden yüklenen medya/görseller |
4. **Configuration → Environment Variables:**
   ```env
   NODE_ENV=production
   PORT=3001
   ALLOWED_ORIGINS=https://www.semerkandtv.com.tr,https://semerkandtv.com.tr,https://www.semerkandway.com,https://semerkandway.com
   JWT_SECRET=BURAYA_EN_AZ_32_KARAKTERLIK_RASTGELE_ANAHTAR
   ```
   *(Not: `JWT_SECRET` girmezseniz ilk açılışta `/app/data/.secrets.json` içinde otomatik üretilir ve kalıcı volume sayesinde korunur.)*
5. **Configuration → Healthchecks:**
   - **Path:** `/api/health` | **Port:** `3001` | **Method:** `GET` *(Dockerfile içinde hazır tanımlıdır.)*
6. **Deploy** butonuna basın.
   - `.dockerignore` sayesinde 50 MB'lık kaynak `.mov` dosyaları build'e dahil edilmez; derleme hızlı tamamlanır.
   - **Auto Deploy** açıksa GitHub `main` dalına her push yaptığınızda Coolify sıfır kesintiyle (graceful `SIGTERM` + `/api/health`) otomatik günceller.

---

## 4. Manuel Linux / Ubuntu Sunucu Kurulumu (PM2 + Nginx)

### Adım 1 — Node.js 22, Git, PM2, Nginx ve Certbot Kurulumu
```bash
sudo apt update && sudo apt install -y curl git nginx certbot python3-certbot-nginx
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
sudo npm install -g pm2
```

### Adım 2 — Projeyi GitHub'dan Sunucuya Çekme
```bash
sudo mkdir -p /var/www
cd /var/www
sudo git clone https://github.com/msalihozer/semerkand-web-portal.git semerkand-portal
sudo chown -R $USER:$USER /var/www/semerkand-portal
```
> **Not:** Depo gizli (Private) ise GitHub Personal Access Token veya SSH anahtarı ile giriş yapın. Mevcut bir sunucudan taşıyorsanız **`data/db.json`** ve **`public/uploads/`** dizinlerini yeni sunucuya kopyalayın.

### Adım 3 — Bağımlılıkları Kurma ve Üretim Derlemesi
```bash
cd /var/www/semerkand-portal
npm install
npm run build
```
Derleme sonucunda `dist/` klasörü oluşur; Express sunucusu (`server/index.js`) hem API'yi hem derlenmiş web arayüzünü hem de `/api/live/...` HLS relay katmanını tek porttan (`3001`) sunar.

### Adım 4 — PM2 ile Kalıcı Olarak Başlatma
Hazır PM2 yapılandırması `deploy/ecosystem.config.cjs` dosyasında tanımlıdır (`www.semerkandtv.com.tr` ve `www.semerkandway.com` için `ALLOWED_ORIGINS` ve `NODE_ENV=production` ön tanımlıdır).

İsteğe bağlı olarak özel bir `JWT_SECRET` üretip `deploy/ecosystem.config.cjs` içine ekleyebilirsiniz (boş bırakırsanız sunucu ilk açılışta `data/.secrets.json` içine otomatik 64 baytlık kriptografik anahtar üretir):
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Uygulamayı başlatın ve sunucu yeniden açıldığında otomatik başlamasını sağlayın:
```bash
cd /var/www/semerkand-portal
pm2 start deploy/ecosystem.config.cjs
pm2 save
pm2 startup
```
*(Not: `instances: 1` olarak bırakın; tek süreç, RAM HLS segment önbelleğinin ve tekil kaynak çekiminin tüm izleyiciler arasında paylaşılmasını sağlar.)*

### Adım 5 — HLS Edge Önbelleği İçin RAM Disk (tmpfs)
```bash
sudo mkdir -p /var/cache/nginx/semerkand_hls
sudo mount -t tmpfs -o size=1G tmpfs /var/cache/nginx/semerkand_hls
```
Sunucu yeniden başladığında RAM diskin otomatik bağlanması için `/etc/fstab` dosyasına şu satırı ekleyin:
```text
tmpfs /var/cache/nginx/semerkand_hls tmpfs defaults,size=1G,mode=0755 0 0
```

### Adım 6 — Her İki Alan Adı İçin SSL Sertifikası Alma
DNS `A` kayıtları yayıldıktan sonra:
```bash
sudo certbot certonly --nginx -d semerkandtv.com.tr -d www.semerkandtv.com.tr
sudo certbot certonly --nginx -d semerkandway.com -d www.semerkandway.com
```
Certbot otomatik yenilemeyi test edin:
```bash
sudo certbot renew --dry-run
```

### Adım 7 — Nginx Yapılandırmasını Etkinleştirme
Hazır yapılandırma dosyası `deploy/nginx-hls-cdn.conf` her iki alan adını (`www.semerkandtv.com.tr` ve `www.semerkandway.com`), HTTP→HTTPS yönlendirmelerini ve HLS segment önbelleğini içerir:
```bash
sudo cp /var/www/semerkand-portal/deploy/nginx-hls-cdn.conf /etc/nginx/sites-available/semerkand-portal
sudo ln -sf /etc/nginx/sites-available/semerkand-portal /etc/nginx/sites-enabled/semerkand-portal
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```
> Eğer `nginx -t` komutu `proxy_cache_path` ile ilgili kapsam uyarısı verirse `proxy_cache_path ...;` bloğunu `/etc/nginx/conf.d/semerkand-hls-cache.conf` içine taşıyıp tekrar `sudo nginx -t && sudo systemctl reload nginx` çalıştırın.

### Adım 8 — Güvenlik Duvarı (UFW)
Port `3001`'i dış dünyaya açmayın; yalnızca Nginx (`80`/`443`) ve SSH (`22`) açık olmalıdır:
```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
```

---

## 5. Windows Sunucu veya Yerel Kurulum

1. **Node.js 22 LTS** kurun.
2. Proje dizininde PowerShell açın:

**Geliştirme Modu (canlı yenileme):**
```powershell
npm install
npm run dev
```
- Arayüz: `http://localhost:5173/`
- Gizli Yönetim Paneli: `http://localhost:5173/x/admin`
- API: `http://localhost:3001`

**Üretim Modu (tek sunucu):**
```powershell
npm install
npm run build
$env:NODE_ENV="production"
$env:PORT="3001"
npm start
```

---

## 6. Yönetim Paneli, YouTube & CDN (Kiloview E3) Canlı Yayın Ayarları

- **Gizli Yönetim Paneli Yolları:**
  - `https://www.semerkandtv.com.tr/x/admin`
  - `https://www.semerkandway.com/x/admin`
- **Tek Yönetici Politikası:** Sistemde yalnızca tek yetkili yönetici hesabı bulunur; dışarıdan kullanıcı kaydı kapalıdır. Kullanıcı adı, e-posta, telefon ve şifre bilgileri panel içindeki **Hesap & Güvenlik** sekmesinden güncellenebilir.
- **Canlı Yayın Kaynağı Seçimi (YouTube / CDN):**
  - Panelde üst çubuktan **SEMERKAND HD** veya **SEMERKAND WAY** seçip **Canlı Yayın & Kanal** sekmesine girin.
  - **YouTube Canlı Yayın Modu (Varsayılan):** `youtube.com/watch?v=...`, `youtube.com/live/...`, `youtu.be/...` veya kanalın 7/24 canlı yayını için `https://www.youtube.com/embed/live_stream?channel=UC...` adresini girip kaydedin.
  - **CDN / Kiloview (HLS) Modu:** İstediğiniz an tek tıkla **CDN / Kiloview (HLS)** seçeneğine geçebilirsiniz; kayıtlı **Birincil** ve **Yedek (Failover)** `.m3u8` adresleriniz silinmeden korunur.
  - **Kaynakları Test Et** butonuyla sunucunun Kiloview E3 cihazlarına erişimini ve gecikme süresini anlık doğrulayın.
  - CDN modunda izleyicilere cihaz IP'leri gösterilmez; yayınlar maskeli `/api/live/hd/playlist.m3u8` ve `/api/live/way/playlist.m3u8` yollarından sunulur.

---

## 7. Güncelleme, Yedekleme ve Sorun Giderme

### GitHub'dan Kod Güncellemesi Alma
> **Önemli:** Canlı sunucuda panelden yaptığınız veri değişikliklerini korumak için güncelleme öncesi `data/db.json` yedeğini alın:
```bash
cd /var/www/semerkand-portal
cp data/db.json ../db.json.bak
git checkout -- data/db.json
git pull origin main
cp ../db.json.bak data/db.json
npm install
npm run build
pm2 restart semerkand-portal
```

### Günlük Yedeklenecek Dosyalar
Tüm site içeriği ve medya dosyaları yalnızca şu üç yerdedir:
1. `data/db.json` (tüm içerikler, akışlar, kanal ayarları ve yönetici kaydı)
2. `public/uploads/` (panelden yüklenen görseller)
3. `data/.secrets.json` (otomatik üretilen JWT gizli anahtarı — `JWT_SECRET` env kullanılmıyorsa)

> **Dikkat:** `npm run seed` komutu `data/db.json` dosyasını sıfırlayıp başlangıç verilerine döndürür; canlı ortamda kullanmayın.

### Faydalı Kontrol Komutları
```bash
pm2 status                         # Uygulama durumunu gör
pm2 logs semerkand-portal          # Canlı API ve [SECURITY] loglarını izle
sudo nginx -t                      # Nginx yapılandırmasını doğrula
curl -I https://www.semerkandtv.com.tr/api/live/hd/playlist.m3u8
curl -I https://www.semerkandway.com/api/live/way/playlist.m3u8
```
