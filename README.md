# BatTech (Helios) Uzay Havası Erken Uyarı Ağı

Bu proje, uzay hava durumunu (Güneş patlamaları, jeomanyetik fırtınalar vb.) anlık olarak analiz eden ve fütüristik bir Apple VisionOS "Glassmorphism" tasarımıyla sunan profesyonel bir web tabanlı izleme ekranıdır.

## 1. Mimari ve Veri Kaynakları

Sistem, tahmin algoritmaları ve veri sunumu için tamamen **NOAA SWPC** (Uzay Hava Tahmin Merkezi) ve kısmi olarak **NASA DONKI** (arşiv) verilerini kullanır. Eski sistemlerde kullanılan yapay varsayımsal algoritmalar tamamen devreden çıkarılmış, yerine "Güneş Leke Dinamiği"ne (Solar Region Summary) bağlı astrofiziksel risk analizi getirilmiştir. **NASA DONKI Flare (FLR) verisi projeden tamamen çıkarılmıştır.**

### A Ünitesi: Gezegensel Durum (Sadece Ekstra Bilgi)
- **Veri Kaynağı:** NOAA Planetary K-index (`noaa-planetary-k-index.json`)
- **Kullanım Yeri:** Sadece sağ üstteki "Global Kesinti Riski" paneli.
- **Nasıl Çalışır:** Dünyanın anlık manyetik bozulma endeksini (Kp) gösterir. Kp >= 7 ise Kritik, >= 5 ise Uyarı olarak arayüze yansır. Bu veri algoritmalarda veya şok dalgası tahminlerinde **kullanılmaz**, sadece anlık "Dünya ne durumda?" sorusuna cevap verir.

### B Ünitesi: Güneş Leke Analizi ve Patlama Riski Algoritması (Ana Tahmin Motoru)
- **Veri Kaynağı:** NOAA Solar Region Summary (`services.swpc.noaa.gov/json/solar_regions.json`)
- **Kullanım Yeri:** "Güneş Lekesi Analizi (Aktif Alan)" ve "Muhtemel Şok Dalgası Beklentisi (Patlama Riski)" panelleri.
- **Nasıl Çalışır:** Sistem, Güneş üzerindeki devasa manyetik bölgelerin (lekelerin) günlük özetini çeker. Tahminler geçmiş verilerin ortalamasından değil, doğrudan Güneş'in **bugünkü** fiziksel durumundan hesaplanır:
  1. **Alan (Area):** Tüm aktif lekelerin Güneş üzerindeki toplam genişliği toplanır.
  2. **Leke Sayısı (Number of Spots):** Aktif olan siyah nokta/leke sayıları toplanır.
  3. **Manyetik Karmaşıklık (Mag Class):** En kritik veridir. Sisteme her manyetik sınıf için bir ağırlık tanımlanmıştır:
     - `Alpha` (A): Temel, tehlikesiz (Ağırlık: 1)
     - `Beta` (B): Çift kutuplu, uyarı seviyesi (Ağırlık: 2)
     - `Beta-Gamma` (BG): Karışık çift kutup, tehlikeli (Ağırlık: 5)
     - `Beta-Gamma-Delta` (BGD): En yüksek riskli manyetik makaslama (Ağırlık: 10)
  4. **Sentetik Güneş Riski İndeksi (SSRI):** Genişlik, Leke Sayısı ve Manyetik Sınıf ağırlıkları formülize edilerek (örneğin: `(Toplam Alan / 50 + Toplam Leke / 2) * Maksimum Manyetik Ağırlık`) sisteme özgü bir "Patlama Tehdidi Skoru" üretilir. Bu skor üzerinden güncel tehlike sınıfı (Kritik, Yüksek, Düşük) belirlenir.

### C Ünitesi: Zaman Makinesi (Geçmiş Uzay Olayları Arşivi)
- **Veri Kaynağı:** NASA DONKI (CME, GST, SEP kayıtları).
- **Kullanım Yeri:** Sağ alt paneldeki takvim (takvim widget'ı).
- **Nasıl Çalışır:** Tıklanan günde Güneş'in Dünya'ya fırlattığı materyaller listelenir.
  - **CME:** Koronal Kütle Atımı (Güneş patlaması sonrası fırlayan bulutlar ve hızı).
  - **GST:** O gün yaşanan jeomanyetik fırtınalar.
  - **SEP:** Parçacık fırtınaları.
  - *(Not: Donki Flare verisi bu bölümden de tamamen kaldırılmıştır).*

### D Ünitesi: 3D Dünya Küresi ve Şehir Arama
- **Veri Kaynağı:** Nominatim OpenStreetMap API'si (`accept-language=tr`).
- **Nasıl Çalışır:** Sol tarafta bulunan 3 boyutlu küre (`react-globe.gl`), fütüristik bir radar ekranı estetigine sahiptir. Arama çubuğuna yazılan şehir, Nominatim'den Türkçe nokta atışı enlem-boylam değerine çevrilir ve 3D kamera o koordinatlara odaklanarak (FlyTo) kullanıcıya gösterir.

## 2. Geliştirici Notları ve Çalıştırma
- Proje kök dizininde `npm run dev` ile çalıştırılır (`localhost:3000`).
- Uygulama, Next.js / React mimarisi ve Tailwind CSS ile tamamen "responsive" ve mobil uyumludur. Sağ panel flex yapılandırması sayesinde dar taşınabilir ekranlarda pürüzsüz kaydırma sağlar.
