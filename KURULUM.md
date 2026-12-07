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

## 3. Linux / Ubuntu Canlı Sunucu Kurulumu

### Adım 1 — Node.js 22, PM2, Nginx ve Certbot Kurulumu
```bash
sudo apt update && sudo apt install -y curl nginx certbot python3-certbot-nginx
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
sudo npm install -g pm2
```

### Adım 2 — Proje Dosyalarını Sunucuya Aktarma
Projeyi `/var/www/semerkand-portal` dizinine kopyalayın (SCP, rsync veya Git ile).

> **Önemli:** `node_modules/` ve `dist/` klasörlerini taşımanıza gerek yoktur (sunucuda kurulup derlenir). Mevcut içeriklerin, ayarların ve yüklenen görsellerin taşınması için **`data/db.json`** ve **`public/uploads/`** dizinlerini mutlaka dahil edin.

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

## 4. Windows Sunucu veya Yerel Kurulum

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

## 5. Yönetim Paneli, Canlı Yayın ve Kiloview E3 Ayarları

- **Gizli Yönetim Paneli Yolları:**
  - `https://www.semerkandtv.com.tr/x/admin`
  - `https://www.semerkandway.com/x/admin`
- **Tek Yönetici Politikası:** Sistemde yalnızca tek yetkili yönetici hesabı bulunur; dışarıdan kullanıcı kaydı kapalıdır. Kullanıcı adı, e-posta, telefon ve şifre bilgileri panel içindeki **Hesap & Güvenlik** sekmesinden güncellenebilir.
- **Canlı Yayın Adresleri & Test:**
  - Panelde üst çubuktan **SEMERKAND HD** veya **SEMERKAND WAY** seçip **Canlı Yayın & Kanal** sekmesine girin.
  - **Birincil** ve **Yedek (Failover)** Kiloview E3 `.m3u8` adreslerini düzenleyip kaydedebilirsiniz.
  - **Kaynakları Test Et** butonuyla sunucunun Kiloview E3 cihazlarına erişimini ve gecikme süresini anlık doğrulayın.
  - İzleyicilere cihaz IP'leri gösterilmez; sistem yayınları maskeli `/api/live/hd/playlist.m3u8` ve `/api/live/way/playlist.m3u8` yollarından sunar.

---

## 6. Güncelleme, Yedekleme ve Sorun Giderme

### Kod Güncellemesi Yapıldığında
```bash
cd /var/www/semerkand-portal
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
