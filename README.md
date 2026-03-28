# BatTech HELIOS: Güneş Fırtınaları Erken Uyarı Ağı - Bilimsel Veri ve Hesaplama Referansı

**Geliştirici:** BatTech (Sefflex)  
**Proje Durumu:** Sürüm 1.0 (Live Data Engine)  

Bu döküman, **HELIOS Uzay Hava Durumu Analiz Motoru**'nun arkasında çalışan algoritmaların, kullanılan gerçek zamanlı ve geçmişe dönük API'lerin ve ekranda gördüğünüz verilerin _tam olarak nasıl_ hesaplandığının bilimsel altyapısını açıklamaktadır.

Sistemimiz geleceği tahmin eden farazi, uydurma yapay zeka modelleri **kullanmaz**. Ekranda görülen tüm metrikler, uzay ajanslarının (NOAA ve NASA) anlık raporlarına ve seçilen tarihlerin geriye dönük 30 günlük istatistiksel trend analizlerine (Poisson Dağılımı ve Frekans Oranlarına) dayanır.

---

## 1. Sistemin Temel Çalışma Prensibi: Zaman Makinesi Mimarisi

Sistem, anlık (jeomanyetik alan) veriler haricinde tüm analizlerini kullanıcının seçtiği **"Referans Tarih" (Zaman makinesi)** üzerinden yapar. Bir tarih seçildiğinde, motor bu tarihte ve bu tarihten önceki _30 günlük_ zaman diliminde gerçekleşen olayların uzay otopsisini çıkarır:

1.  **O Günün Kesin Verileri:** Seçilen takvim gününde gerçekleşen olaylar (CME, FLR, GST, SEP).
2.  **Aylık İstatistiksel Trend (30 Günlük Pencere):** Seçilen tarihten geriye doğru 30 gün taranarak, Dünya'yı vurma ihtimalleri, Güneş lekesi yoğunluğu ve patlama frekansları hesaplanır.

---

## 2. API Veri Kaynakları ve Algoritmik Modüller

### A. Gezegen Geneli Kesinti Riski ve Sistem Durumu Analizi
**Veri Kaynağı:** NOAA Space Weather Prediction Center (SWPC)  
**API Ucu:** `products/noaa-planetary-k-index.json` (Anlık Canlı Veri)  
**Temsil Ettiği Bilimsel Değer:** K-Index (Kp)

**Bilimsel Altyapı:** Kp indeksi, Dünya'nın manyetik alanındaki bozulmaları ölçer (0 ile 9 arasında logaritmik bir ölçektir). Değer ne kadar yüksekse, jeomanyetik fırtına (Geomagnetic Storm) o kadar güçlüdür.

**Hesaplama Algoritması:**
Sistem her zaman API'den gelen en son (en güncel) Kp indeksini çeker.
- **Şayet $Kp \ge 7$ (G3 - G5 Fırtına Sınıfı):** Sistem durumu `"Critical"` (Kritik/Kırmızı) moduna geçer. Global Kesinti Riski **"Yüksek"** olarak atanır.
- **Şayet $5 \le Kp < 7$ (G1 - G2 Fırtına Sınıfı):** Sistem durumu `"Warning"` (Uyarı/Sarı) moduna geçer.
- **Şayet $Kp < 5$ (Sakin Sınıf):** Sistem durumu `"Safe"` (Güvenli/Yeşil) moduna geçer. Global Kesinti Riski **"Düşük"** olarak atanır.

---

### B. Bölgesel Risk Analizi (Yörünge Hedefleme Kiti)
Kullanıcının harita üzerinden girdiği veya arattığı koordinatın enlem ($X$ - latitude) değeri, canlı Kp indeksi modifikasyon eşikleriyle çarpıştırılır. Sistem uzay hava durumunun o bölgedeki teknolojik altyapıyı tehdit edip etmediğini ölçer.

**Hesaplama Algoritması:**
- **$Kp \ge 9$:** Tüm enlemler için mutlak risk - `"Kritik Risk - Sistem Çöküşü (Tüm Enlemler)"`.
- **$Kp \ge 7$ ve $Enlem (X) \ge 40^\circ$:** `"GPS ve Ağ Kesintisi. Yüksek Riskli Bölge!"`
- **$Kp \ge 5$ ve $Enlem (X) \ge 60^\circ$:** Kutuplara yakın bölgelerde radyoaktif kalkan aşınması - `"Geomanyetik Fırtına: Aurora Gözlemi Olası"`.
- **Diğer Tüm Durumlar:** `"Uzay Hava Durumu Stabil. Taranan Bölge Güvende."`

---

### C. Muhtemel Şok Dalgası Beklentisi (Güneş Patlaması / Flare Analizi)
**Veri Kaynağı:** NASA DONKI (Space Weather Database Of Notifications, Knowledge, Information)  
**API Ucu:** `/DONKI/FLR` (Solar Flares)  
**Zaman Çerçevesi:** Seçilen tarihten önceki 30 Günlük pencere verisi.

Kehanet veya geleceği okuma motoru değildir. Üretilen süre tamamiyle matematiksel olay frekansı formülüne dayanır. 

**Hesaplama Algoritması:**
1.  **Frekans (Lambda, $\lambda$):** Son 30 gündeki toplam Güneş Patlaması (FLR) sayısı bulunur. $\lambda = \frac{Toplam Patlama}{30}$ formülüyle günlük ortalama patlama oranı elde edillir.
2.  **Ortalama Bekleme Aralığı (Mean Interval):** Ortalama kaç günde bir patlama olduğu $T_{mean} = \frac{1}{\lambda}$ formülünden üretilir. 
3.  **Son Olayın Tespiti:** NASA DONKI listesindeki _en son patlamanın_ tam saniyesi alınarak seçilen gün ile arasındaki fark bulunur ($G_{fark}$).
4.  **Tahmini Bekleme Süresi:** $T_{firlat} = \max(0, T_{mean} - G_{fark})$.

**Ekrana Yansıması:**
Patlama riski için kalan gün devasa yansıtılırken, altında *"X Gün (30 günde Y patlama oldu)"* formatında ham analiz şeffafça sunulur. Eğer 30 günde hiç veri yoksa güvenli mod devreye girer.

---

### D. Dünya Çarpışma Probabilitesi (CME Darbe Analizi)
**Veri Kaynağı:** NASA DONKI  
**API Ucu:** `/DONKI/CME` (Coronal Mass Ejections - Koronal Kütle Atımı)  
**Zaman Çerçevesi:** Seçilen tarihten önceki 30 Gün.

Koronal kütle atımları (CME), Güneş'in taç tabakasından saniyede yüzlerce kilometre hızla uzaya saçılan milyarlarca tonluk devasa plazma bulutlarıdır. 

**Hesaplama Algoritması:**
1.  API üzerinden dönen 30 günlük zaman çerçevesindeki tüm CME olayları taranır.
2.  Her bir patlamanın altındaki bilimsel uzay analiz dizisine (`cmeAnalyses`) girilir.
3.  Eğer araştırmacılar ve uzay gözlemevleri, kütlenin yönelimine `isEarthDirected = true` olarak karar kılmışsa, kütlenin istikameti "Dünya" olarak sayılır.
4.  **Gerçek Yüzde Oranı:** $P_{Darbe} = (\frac{IsEarthDirected\ Olay\ Sayısı}{Toplam\ Gerçekleşen\ CME}) \times 100$.

**Ekrana Yansıması:**
Hesaplanan gerçek çarpışma oranı (`%X`) olarak UI'a verilirken modülün doğruluğu için ham CME analiz sayıları da (`(%X Oran, Y / Z CME)`) şeklinde gösterilir. Sistem aynı zamanda gerçekleşmiş son CME'nin bilimsel raporunu (Note) alarak sol widget üzerinde **Jurnal / Açıklama** olarak sunar.

---

### E. Güneş Leke Kümesi (Aktif Alan Radar Sayacı)
**Veri Kaynağı:** NASA DONKI (FLR)  
**Zaman Çerçevesi:** Seçilen tarihten önceki 30 Gün.

Güneş'in manyetik yüzeyindeki karanlık bölgelere (Güneş Lekeleri / Aktif Bölgeler) kod isimleri tahsis edilir (Örn: `N15W42`). Fırtınaların ve patlamaların ana yuvaları bunlardır.

**Hesaplama Algoritması:**
1.  Yukarıdaki 30 günlük Güneş Patlaması modülü çalıştığında her fırtınanın çıktığı kaynak konumu (`sourceLocation`) yakalanır.
2.  Aynı lekeden günlerce birden fazla defa patlama çıkabileceğinden, lekelerin mükerrer sayılmaması için koordinat grupları (ilk 3 harf/sayı) bir Set'e itilir.
3.  Geçmiş 30 gün içinde aktifleşmiş ve Dünya istikametinde patlama yapıp varlık göstermiş benzersiz leke gruplarının toplamı, **"Aktif Leke Merkezi"** olarak ekrana basılır.

---

### F. Günlük Uzay Olayları Kataloğu (Zaman Makinesi Sağ Alt Takvim Widget'ı)
**Veri Kaynağı:** NASA DONKI Endpointleri  
**Zaman Çerçevesi:** Seçilmiş olan *Sadece O Tek Gün* (`startDate` ve `endDate` eşitleyerek çağırılır).

Bu sistem o gün Güneş'te net ve kesin olarak neler yaşandığının kaydını dökmek üzere 4 farklı uzay endpointini (CME, FLR, GST, SEP) birleştirilmiş bir Paralel İstek motoruna atar:
1.  **CME (Koronal Kütle Atımı):** O gün gerçekleşen püskürmeler.
2.  **FLR (Güneş Patlaması):** Olayın sınıflanmış (X, M, C sınıfı) güç tespiti ve zamanı.
3.  **GST (Jeomanyetik Fırtına):** Magnetik etkinin ölçümü ve gezegene teması.
4.  **SEP (Güneş Enerjik Parçacık):** Uyduların tespit ettiği tehlikeli ışınım ölçümü.

Tüm bu endpointlerden dönen sensör uyarı sayıları toplanıp **"Günlük Toplam Olay"** tespiti çıkartılarak, seçili günün radyasyon şiddeti net bir rakama dökülür.

---

## Özet Olarak Helios Ekosistemi:

BatTech HELIOS Güneş Fırtınaları Ağı; *"üç gün sonra dünya yanacak"* veya *"yarın fırtına dünyayı bitirecek"* şeklinde asılsız kurgular inşa etmez. Sadece **verilen zaman dilimlerinin gerçek otopsisini çıkarır**. Olayları sayar, gerçekleşen patlamaları gruplandırır, NASA'nın gözlemlerini alır ve veriyi profesyonel bir matematiksel istatistik arayüzü formunda sunar. Yani siz ekrandaki `%25 Olasılık` metinini okuduğunuzda, aslında hesaplanmış rastgele bir risk yüzdesini değil, **geçmiş 30 gün içerisinde yaşanan her 4 patlamadan 1'inin bizim evimize yöneldiğinin** somut kanıtını görüyorsunuz demektir.
