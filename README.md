# NEXUS – Personal Life Dashboard

> **Your Life. One Dashboard.**  
> Modern, karanlık cam (glassmorphism) tasarımlı, çok cihazlı (PC, Mobil, TV), **tamamen tarayıcı tabanlı** ve **GitHub Pages** uyumlu kişisel yaşam yönetim uygulaması.

---

## Öne Çıkan Özellikler

- **Sıfır Build & Framework Yok:** Saf HTML5, CSS3 ve Vanilla JavaScript (ES6+). GitHub Pages üzerinde doğrudan çalışır.
- **Premium Dark Glassmorphism Tasarım:** Siyah/antrasit zemin, turkuaz ve elektrik mavisi detaylar, 3 farklı vurgu teması (Turkuaz & Mavi, Zümrüt & Turkuaz, Safir & Mor).
- **Özelleştirilebilir Dashboard & Widget Sistemi:** Büyük dijital saat, güncel tarih, günün özeti, canlı hava durumu (Open-Meteo + çevrimdışı önbellek), aylık finans özeti, bugünkü görevler, yaklaşan etkinlikler, hatırlatmalar, alışveriş listesi ve hızlı notlar. Widget'lar sürükle-bırak veya butonlarla sıralanabilir ve gizlenebilir.
- **Finans Modülü:** Gelir/gider ekleme, kategori yönetimi, ödeme yöntemleri, aylık bütçe limitleri, borç/alacak takibi (kısmi ödeme destekli), birikim hedefleri, Chart.js grafikleri (6 aylık trend + kategori dağılımı), aylık raporlar ve CSV dışa aktarma.
- **Görevler & Ajanda:** Öncelik, kategori, arama, filtreler, tamamlanma oranı ve otomatik tekrarlanan görevler (günlük / haftalık / aylık).
- **Etkileşimli Takvim:** Günlük, haftalık ve aylık görünüm. Etkinlikler, görevler ve araç muayene/sigorta/kasko tarihleri tek takvimde.
- **Ev Yönetimi:** Kategorize alışveriş listesi, ev envanteri ve ürün stokları (`+/-` hızlı stok ve düşük stok uyarısı), garanti bitiş takibi ve servis/bakım hatırlatmaları.
- **Araç Takibi:** Çoklu araç desteği, plaka rozeti, kilometre güncelleme, periyodik bakım, muayene, trafik sigortası ve kasko geri sayımları, yaz/kış lastik takibi, masraf geçmişi ve grafik analizi.
- **Notlar:** Hızlı not ekleme, kategori, etiket filtreleme, anlık arama, sabitleme, kopyalama, renk vurgusu, düzenleme ve silme.
- **TV Modu (`tv.html`):** Uzaktan okunabilir dev arayüz, uzaktan kumanda yön tuşları (`↑↓←→`, `Enter`, `F`, `R`, `ESC`) tam desteği ve OLED yanma koruması (hafif piksel kaydırma).
- **Mobil Mod:** Sabit alt navigasyon çubuğu, dokunmatik büyük kontroller, kaydırılabilir yan menü ve tam responsive düzen.
- **Kalıcı Depolama & Yedekleme:** Tüm CRUD verileri **IndexedDB**'de, küçük kullanıcı tercihleri `LocalStorage`'da saklanır. Tek tıkla **JSON yedekleme/geri yükleme** ve modül bazlı **CSV dışa aktarma**.
- **PWA & Çevrimdışı Çalışma:** `manifest.json` ve `sw.js` ile ana ekrana eklenebilir ve internet olmadan açılabilir.

---

## Demo Veriler Hakkında

İlk açılışta uygulamanın tüm ekranlarını hemen deneyimleyebilmeniz için gerçekçi Türkçe **demo veriler** otomatik yüklenir.
- Üst çubukta amber renkli **"Demo Veri Aktif"** etiketi görünür.
- **Ayarlar & Yedek** ekranından istediğiniz zaman **"Tüm Verileri Sil"** ile temiz bir başlangıç yapabilir veya **"Demo Verileri Yükle"** ile örnek verileri geri getirebilirsiniz.

---

## Dosya Yapısı

```text
nexus/
├── index.html
├── tv.html
├── manifest.json
├── sw.js
├── .nojekyll
├── README.md
└── assets/
    ├── css/
    │   ├── style.css
    │   ├── responsive.css
    │   └── tv.css
    ├── js/
    │   ├── database.js      # IndexedDB + gelecek API adaptör katmanı
    │   ├── app.js           # Router, modal, toast, hava durumu, PWA
    │   ├── dashboard.js     # Ana sayfa ve widget sistemi
    │   ├── finance.js       # Finans ve Chart.js grafikleri
    │   ├── tasks.js         # Görevler ve tekrarlanan işler
    │   ├── calendar.js      # Günlük / haftalık / aylık takvim
    │   ├── home.js          # Alışveriş, envanter, garanti, servis
    │   ├── vehicle.js       # Araç, KM, bakım, lastik, poliçe
    │   ├── notes.js         # Hızlı not, etiket ve sabitleme
    │   ├── settings.js      # Ayarlar, JSON/CSV yedek, tema
    │   └── tv.js            # TV modu ve kumanda desteği
    └── icons/
        ├── icon.svg
        ├── icon-192.png
        ├── icon-512.png
        ├── icon-maskable-512.png
        ├── apple-touch-icon.png
        └── favicon-32.png
```

---

## Gelecekte C# ASP.NET Core / Supabase Bağlama

Veri katmanı (`assets/js/database.js`) **Adapter Pattern** ile ayrılmıştır. İlk sürümde `IndexedDBAdapter` aktiftir. İleride sunucu tabanlı bir API eklemek için arayüz modüllerini değiştirmeden yeni adaptörü bağlayabilirsiniz:

```js
const apiAdapter = new NexusAdapters.RemoteApiAdapter(
  'https://api.siteniz.com/api/v1',
  () => localStorage.getItem('jwt_token')
);
await NexusDB.setAdapter(apiAdapter);
```

Beklenen REST uç noktaları her store için: `GET /{store}`, `GET /{store}/{id}`, `PUT /{store}/{id}`, `DELETE /{store}/{id}`, `DELETE /{store}`.

---

## Yerel Ortamda Test Etme

Service Worker ve ES modül davranışlarını tam test etmek için dosyaları basit bir yerel HTTP sunucusuyla açın (`file://` yerine):

**Node.js ile:**
```bash
npx serve .
```

**Python ile:**
```bash
python -m http.server 8080
```

Ardından tarayıcıda:
- Ana Panel: `http://localhost:8080/`
- TV Modu: `http://localhost:8080/tv.html`

---

## GitHub'a Yükleme Talimatları

1. GitHub'da yeni bir repository oluşturun (örneğin `nexus`).
2. `nexus` klasöründe terminali açın ve şu komutları çalıştırın:

```bash
git init
git add .
git commit -m "İlk sürüm: NEXUS Personal Life Dashboard"
git branch -M main
git remote add origin https://github.com/KULLANICI_ADINIZ/nexus.git
git push -u origin main
```

---

## GitHub Pages Yayınlama Adımları

1. GitHub repository sayfanızda **Settings** sekmesine gidin.
2. Sol menüden **Pages** bölümünü seçin.
3. **Build and deployment** altında **Source** seçeneğini **Deploy from a branch** yapın.
4. **Branch** olarak `main` ve klasör olarak `/ (root)` seçip **Save** butonuna tıklayın.
5. 1–2 dakika içinde siteniz şu adreste yayına alınır:
   - `https://KULLANICI_ADINIZ.github.io/nexus/`
   - TV Modu: `https://KULLANICI_ADINIZ.github.io/nexus/tv.html`

> **Not:** Projede `.nojekyll` dosyası bulunur ve tüm dosya yolları **relative** (`./...`) olarak tanımlanmıştır; bu sayede GitHub Pages alt dizininde (`/nexus/`) 404 hatası olmadan çalışır.

---

## Lisans

Kişisel kullanım için geliştirilmiştir. İstediğiniz gibi özelleştirebilirsiniz.
