# HELIOS: Uzay Havası Erken Uyarı ve Analiz Ağı

**HELIOS**, Güneş patlamaları, jeomanyetik fırtınalar ve radyasyon olaylarını gerçek zamanlı olarak Dünya haritası üzerinde modelleyen profesyonel, web tabanlı bir "Uzay Hava Durumu (Space Weather)" izleme ve analiz ekranıdır.

Fütüristik bir **Cyberpunk HUD (Head-Up Display)** konseptiyle tasarlanan sistem; tamamen bilimsel NASA ve NOAA verilerini temel alarak çalışır. Olası felaket senaryolarını, kurgusal ama gerçeğe yakın bir **Sentetik Risk İndeksi (SSRI)** algoritması ve entegre GPU tabanlı WebGL Isı Haritaları (Heatmap) aracılığıyla görselleştirir.

---

## 🚀 Öne Çıkan Özellikler

### 1. 3D İnteraktif Dünya ve Manyetik Kutuplar
- **WebGL Motoru:** `react-globe.gl` ve Three.js altyapısıyla desteklenen pürüzsüz 3D dünya deneyimi.
- **Manyetik Eksen Simülasyonu:** Dünyanın coğrafi ekseninden bağımsız, güncel manyetik kuzey (Kırmızı) ve güney (Mavi) kutuplarını gösteren dinamik çekirdek çubukları.

### 2. Canlı Risk Katmanları (KDE Heatmap)
GPU üzerinden anlık hesaplanan *Kernel Density Estimation* (Çekirdek Yoğunluk Kestirimi) algoritması ile 3 farklı etkileşim haritası oluşturulur:
- **Aurora Ovali:** Kutuplarda yoğunlaşan iyonosferik etkileşim bölgesi.
- **SEP Radyasyonu:** Ekvatoral bölgelere kadar inebilen Solar Energetik Parçacık fırtınaları.
- **GIC (Elektrik Akımı):** Yeraltı maden zenginliği ve tektonik hatlara göre indüklenen jeomanyetik akımlar.

### 3. Akıllı Bölgesel Analiz & Kalkan Protokolü
- Harita üzerinden seçilen veya "Gece/Gündüz" çizgisine göre aranan bölgenin yörünge koordinatları (Enlem/Boylam) tespit edilir.
- Seçilen bölgenin o anki "Isı Haritası" yoğunluğuna göre **"Bölgesel Etki Analizi"** yapılır.
- Tehlike durumunda **Acil Durum & Altyapı Koruma Planı (Önlem & Aksiyon Modalı)** devreye girerek, o bölgedeki havacılık, şebeke ve uydu haberleşmesi için spesifik savunma protokolleri önerir.

### 4. Manyetik Simülatör (GSM)
- Gezegenlerarası Manyetik Alanın (IMF) yönelimlerini simüle etme imkanı sunar.
- **Bx, By, Bz** faktörleri ve **Sarmal Yönü (Helicity)** manipüle edilerek, şok dalgasının Dünya manyetosferiyle nasıl çarpışacağı test edilebilir. 
- Bu veriler, sanal bir `Tahmini Kp İndeksi` ve `Bağlantılı Fırtına Şiddeti (G1 - G5)` değeri üretir.

### 5. Sentetik Uzay Riski İndeksi (SSRI)
- Veriler **NOAA SWPC** ve **NASA DONKI** API'leri üzerinden canlı (ve geçmişe dönük anlık) olarak çekilir.
- Güneş'in o günkü toplam leke sayısı, yayılım alanı ve en kritik **Manyetik Sınıfı** (Alpha, Beta, Beta-Gamma-Delta vb.) baz alınarak özgün bir Tehdit Skoru oluşturulur.
- Geçmiş günlerle yapılan "trend analizi" sonucunda, Koronal Kütle Atımı (CME) olasılığı hesaplanır.

---

## 💻 Mimari ve Tasarım Dil

Sistem, bir gözlem evindeki ana izleme ekranı hissini verebilmesi için tasarlandı:
- **Mobil Uyumluluk:** Responsive Tailwind CSS mimarisi sayesinde dev bilgisayar monitörlerinde yatay asılı "Glassmorphism" paneller halinde dururken; cep telefonlarında dikey formda mükemmel bir şekilde dizilir. Mobilde, Dünya'yı serbestçe çevirebilmeniz için paneller arası özel şeffaf interaktif dokunmatik alanlar bırakılmıştır.
- **Teknoloji Yığını:** Next.js (React), TailwindCSS, Three.js, Date-fns, Axios, ve Lucide Icons.

## ⚙️ Kurulum ve Çalıştırma

Proje standart bir Next.js uygulamasıdır:

```bash
# Bağımlılıkları yükle
npm install

# Geliştirici sunucusunu başlat
npm run dev
```
Uygulama yayına girdikten sonra tarayıcınızda `http://localhost:3000` adresinden HUD paneline giriş yapabilirsiniz.

> **Uyarı:** Bu yazılım, tamamen görselleştirme, simülasyon ve uzay hava durumu eğitim/test amaçlıdır. Canlı NOAA/NASA API'lerini kullanmasına rağmen SSRI ve Bölgesel Analiz algoritmaları kurgusaldır, gerçek acil durum uyarı sistemleri yerine kullanılamaz.
