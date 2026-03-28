# BatTech Güneş Fırtınaları Erken Uyarı Ağı - Veri Analiz ve Hesaplama Rehberi

Bu belge, sistemin arkasında çalışan algoritmaların, API'lerden çekilen verilerin ve yapılan hesaplamaların **matematiksel veya tahmini hiçbir yapay zeka/gelecek modeli olmadan**, tamamen geçmişteki **gerçek ve somut NASA/NOAA verilerine** dayanarak nasıl çalıştığını açıklar.

Hiçbir veri uydurulmaz veya geleceğe yönelik farazi bir yüzde verilmez. Her şey kullanıcının Takvim (Zaman Makinesi) üzerinden seçtiği tarihe ve o tarihin geçmişine endekslidir.

---

## 1. Zaman Makinesi (Takvim Odaklı Çalışma Prensibi)
Sistemdeki tüm veriler **"Seçilen Tarih"** modülüne bağlıdır. Gelecek tarihler seçilemez (Maksimum bugün).

Kullanıcı bir tarih seçtiğinde sistem 2 farklı zaman dilimi için veri çeker:
1. **O Günün Kesin Verileri (1 Günlük):** Kullanıcının seçtiği günde tam olarak ne yaşandığı.
2. **O Günden Önceki 30 Gün (Aylık Trend):** İstatistiksel durumlar, Dünya'ya çarpma oranları ve patlama sıklığı için kullanılan veri seti.

---

## 2. Global Kesinti Riski ve Sistem Durumu (NOAA)
**API:** NOAA Planetary K-Index (`products/noaa-planetary-k-index.json`)  
Bu veri daima **anlık (canlı)** olarak çekilir. Geriye dönük değil, sistemin şu anki güncel Kp (Jeomanyetik fırtına endeksi) durumunu verir.

**Hesaplama Mantığı:**
Endeksteki en son (güncel) değer alınır.
*   **Kp >= 7 (Kritik):** Sistem Durumu **"Critical"** (Kırmızı) olur. Global Kesinti Riski **"Yüksek"** olarak atanır.
*   **Kp >= 5 (Uyarı):** Sistem Durumu **"Warning"** (Sarı) olur.
*   **Kp < 5 (Güvenli):** Sistem Durumu **"Safe"** (Yeşil) olur. Global Kesinti Riski **"Düşük"** olarak atanır.

---

## 3. Muhtemel Şok Dalgası Beklentisi (Güneş Patlaması / Flare Analizi)
**API:** NASA DONKI (FLR) - *Seçilen tarihten önceki 30 günü baz alır.*

Burası geleceği "tahmin" etmez, **geçmiş 30 günün istatistiksel ortalamasını** hesaplar.

**Hesaplama Mantığı:**
1. Son 30 günde toplam kaç Güneş Patlaması (Flare) yaşandığı sayılır.
2. **Günlük Ortalama Oran (λ [Lambda]):** `Toplam Patlama / 30`
3. **Ortalama Patlama Aralığı:** `1 / Ortalama Oran` (Örneğin 30 günde 15 patlama varsa, oran 0.5'tir. Aralık 1/0.5 = 2 gündür. Yani istatistiksel olarak her 2 günde 1 patlama yaşanmıştır).
4. **Son Patlamadan Geçen Süre:** Seçilen tarih ile o 30 günlük süreçte yaşanan **en son patlamanın** zamanı arasındaki gün farkı.
5. **Beklenen Süre:** `(Ortalama Patlama Aralığı) - (Son Patlamadan Geçen Süre)`. Eğer bu değer 0'ın altındaysa 0 kabul edilir.

**Ekrana Yansıyan Sonuç:**
`X Gün İçinde (30 günde Y patlama oldu)`  
*(Eğer son 30 günde veri yoksa "Son 30 günde patlama yok" yazar.)*

---

## 4. Güneş Leke Kümesi (Aktif Alan Sayısı)
**API:** NASA DONKI (FLR) - *Seçilen tarihten önceki 30 günü baz alır.*

Uzay ajansları, Güneş üzerindeki devasa leke gruplarına isim / kod verir. (Örneğin: N15W42, S10E20).

**Hesaplama Mantığı:**
1. Son 30 günde patlama yaşanan tüm olayların `sourceLocation` (Kaynağın Konumu) parametreleri alınır.
2. Koordinatların sadece ilk 3 karakteri (bölgesi) çekilir ve benzersiz olanlar sayılır. (Birden fazla patlama aynı lekeden gelebilir, bu sistem her lekeyi yalnızca 1 kez sayar).
3. Bu sayı **"Güneş Leke Kümesi (Aktif Alan)"** olarak ekrana basılır.

---

## 5. Dünya Çarpışma Probabilitesi (CME Analizi)
**API:** NASA DONKI (CME) - *Seçilen tarihten önceki 30 günü baz alır.*

Bu modül, Güneş'in püskürttüğü kütlelerin "Dünya isabet oranını" gösterir. Olasılık tahminleri kullanmaz, yalnızca o dönemin **gerçek vurma yüzdesini** (istatistik) verir.

**Hesaplama Mantığı:**
1. Son 30 küsur günde gerçekleşmiş **tüm CME (Koronal Kütle Atımları)** listelenir.
2. Analiz raporlarına bakılarak `isEarthDirected === true` (Dünya yönelimli) ibaresi olanlar ayrı olarak sayılır.
3. **Gerçek Yüzde:** `(Dünya Yönelimli CME Sayısı / Toplam CME Sayısı) * 100`

**Ekrana Yansıyan Sonuç:**
`%X Oran (Y / Z CME)` — *(Örnek: %25 Oran (5 / 20 CME) -> Yani son 30 günde gerçekleşen 20 kütle atımından 5 tanesi tam isabetle Dünya'ya doğru gelmiştir.)*

---

## 6. Günlük Uzay Olayları (Sağ Alt Takvim Widget'ı)
**API:** NASA DONKI - *Yalnızca kullanıcının seçtiği o TEK GÜNÜ baz alır.*

Paralel olarak 4 ayrı API sorgusu başlatılır:
1. **CME (Koronal Kütle Atımı):** O gün tespit edilen gaz kümelerinin bilimsel notlarını (`note`) ekrana listeler. Bulunamazsa "Bu tarihte CME gözlenmedi." der.
2. **FLR (Güneş Patlaması):** Olayın sınıfını tehlikesine göre (X, M, C, B), kaynağın yerini ve saatini listeler.
3. **GST (Jeomanyetik Fırtına):** Olası bir manyetik etkinin tespit edilip edilmediğine (Kp Index raporlarına) bakar.
4. **SEP (Güneş Enerjik Parçacık):** Uyduların yüksek radyasyon parçacığı ölçüp ölçmediğini gösterir.

**Toplam Özet:** Bu 4 kategorideki o gün gerçekleşen olayların sayısal toplamı, widget'in en altına **"Günlük Toplam Olay"** olarak basılır.

---

## Özetle: 
BatTech Güneş Fırtınaları Ağı; "üç gün sonra dünya yanacak" şeklinde matematiksel kurgu yapmaz. Sadece **verilen tarih aralığının gerçek otopsisini çıkarır**. Geçmiş dönemin ortalamasına bakar, gerçekleşenleri sayar, NASA'nın net verilerini işler ve bir istatistik paneli sunar.
