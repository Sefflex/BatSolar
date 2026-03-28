# BatTech Güneş Fırtınaları Erken Uyarı Ağı - Veri Analiz ve Algoritma Rehberi

Bu belge, "BatTech Güneş Fırtınaları Erken Uyarı Ağı" sisteminin arkasında çalışan veri manipülasyon hatlarını, risk değerlendirme algoritmalarını ve verilerin nasıl işlendiğini **matematiksel ve analitik olarak şeffaf** bir şekilde detaylandırır. 

Sistemde tahmini (farazi) hiçbir kurgu modellemesi yer almamaktadır. Platform; yalnızca **NOAA (National Oceanic and Atmospheric Administration) Uzay Hava Tahmin Merkezi (SWPC)**'nin sağladığı anlık gözlem verilerini girdi olarak kullanır ve somut bir risk skorlama motoru (SSRI) işletir.

Geçmiş iterasyonlarda kullanılan "Zaman Makinesi" konsepti ve NASA DONKI bağımlılıkları veri kirliliği ile "tahmin" yanılgısı yarattığı için tamamen tasfiye edilmiştir. Platform anlık **Gözlem ve Risk Analizi Radar** moduna geçirilmiştir.

---

## 1. Veri Kaynakları ve Veri Boru Hattı (Data Pipeline)

Sistem aktif olarak iki ana canlı veri servisinden beslenir:
1. **Jeomanyetik Aktivite İndeksi:** `https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json`
2. **Güneş Gözlem Analizi (SRS):** `https://services.swpc.noaa.gov/json/solar_regions.json`

Sistem, yayımlanan son veri kümelerinin resmi oluşturulma tarihlerini (`observed_date`) kıyaslayarak sadece geçerliliği olan o güne ait veriyi çeker. 

> [!IMPORTANT]
> Sistem, gün tamamlanmadan eksik gelen parsiyel verileri manipüle etmez. UI üzerinde **`GÜNEŞ LEKE DURUMU (NOAA SRS - YYYY-MM-DD)`** formatında gösterilen tarih indikatörü, analize giren JSON nesnesinin ilgili zaman dilimine aittir.

---

## 2. Jeomanyetik Kp İndeksi ve Global Sistem Durumu

**Veri:** NOAA Planetary K-Index.  
Sistem her döngüde güncel (en son gözlemlenen) jeomanyetik Kp indeksini çeker. Bu indeks 0 ile 9 arasında logaritmik bir skaladır.

**Operasyonel Durum Kararları:**
*   Dizi içerisinden alınan en son `Kp_Index` <= 4 ise: Sistem Durumu **"Safe"** (Normal), Global Kesinti Riski **Düşük**.
*   `Kp_Index` >= 5 ve <= 6 ise: Sistem Durumu **"Warning"** (Uyarı Fazı - Minimal şebeke dalgalanmaları ihtimali).
*   `Kp_Index` >= 7 ise: Sistem Durumu **"Critical"** (Kırmızı Alarma Geçiş), Global Kesinti Riski **Yüksek**.

---

## 3. Sentetik Risk İndeksi (SSRI) ve Güneş Leke Dinamiği

**Veri:** NOAA Solar Region Summary (SRS - Aktif Güneş Bölgeleri Listesi).

Uzay havası felaketleri birdenbire gerçekleşmez, manyetik karmaşıklıktaki birikime tabidir. Bu yüzden sistem, o an gözlemlenen her bir lekenin **Büyüklüğü (Area)**, **Çekirdek Sayısı (Number of Spots)** ve en önemlisi **Manyetik Topolojisini (Mag_Class)** baz alan bilimsel bir Sentetik Risk İndeksi (SSRI) oluşturur.

### 3.1. Manyetik Sınıf Çarpansal Ağırlıkları ($w$)
Lekelerin taşıdığı "kutuplaşma stresi" (Magnetic Shear), riskin kalbini oluşturur:
*   `A` (Alpha): Manyetik bozulma az, kutuplaşma stabil $\rightarrow$ $w = 1$
*   `B` (Beta): Standart çift kutuplu konfigürasyon $\rightarrow$ $w = 2$
*   `BG` (Beta-Gamma): Kutuplar iç içe geçmiş, nötrleştirme zor $\rightarrow$ $w = 5$
*   `D` (Delta): Farklı zıt kutuplar tek bir çekirdekte kaynaşmış (En tehlikeli patlama öncülü) $\rightarrow$ $w = 10$

### 3.2. SSRI Denklem Formülü
Hesaplama döngüsü o gün yayında olan `n` adet tüm güneş bölgelerini tek tek tarar:

$SSRI = \sum_{i=1}^{n} \left( \frac{Area_i}{50} + \frac{Spots_i}{2} \right) \times w_i$

Matematiksel karşılığı: Lekelerin yüzey alanı (mikro-yarıküresel birim) normalize edilir ve noktasal yoğunluğu (çeşitliliği) ile toplanıp, taşıdıkları patlamaya hazır manyetik potansiyel enerjinin ($w$) çarpımı sistemin anlık **Genel Güneş Tehdit Skorunu** çıkartır. Bulunan skor 100'ün üzerine çıkmaya başladıkça SSRI "Ekstrem" uyarı düzeyine geçer.

---

## 4. Dinamik Evrim Trendi: CME (Koronal Kütle Atımı) Olasılığı

Bu modülde geçmişe dayalı astrolojik "takvim" sayacı değil, aktif lekenin fiziksel büyüme hızına bağlı bir "Termodinamik Baskı Yüzdesi" devrededir. Patlamaların (CME) asıl kuralı şudur: *Manyetik alan kırılması, sadece bölgenin anlık büyüklüğüne değil, varoluşundan veya gözlemin başladığı ilk günden itibaren ne kadar **hızlı ve agresif** büyüdüğüne bağlıdır.*

Sistem, NOAA analizinden **API'nin sunduğu maksimum geçmiş (Tüm Zamanlar / Mevcut Gün Serisi)** verisini matrisine alır. En eski referans gün (İlksel Gözlem) ve seçili gün (Bugün/Kayıt Günü) için SSRI skorları çıkartılır.

### 4.1. Büyüme Trend İvmesi Hesabı ($T_{evrim}$)
$T_{evrim} = \frac{SSRI_{Bug\ddot{u}n} - SSRI_{\dot{I}lk\ G\ddot{o}zlem\ G\ddot{u}n\ddot{u}}}{SSRI_{\dot{I}lk\ G\ddot{o}zlem\ G\ddot{u}n\ddot{u}}}$

*(Örn: Kayıttaki en eski gün Sentetik Skoru 50 olan güneş yüzeyi, bugün skorunu 100'e fırlattıysa $T_{evrim} = +1.0$ (Yani %100 oranında inanılmaz bir büyüme hızı) demektir.)*

### 4.2. Nihai Yüzde Hesaplanması
CME Olasılığı bir taban skordan başlar ve tüm zamanlara yayılan bu evrim hızına göre cezalandırılır/ödüllendirilir.
*   **Temel (Base) Risk Olasılığı:** $(SSRI_{Bug\ddot{u}n} / 250) \times 40$ (Skor doğrusal şekilde en fazla %40 baz risk oluşturabilir).
*   **Trend Çarpan Katsayıları:**
    *   Eğer $T_{evrim} > 0.5$ ise: (**Hızlı Büyüme - Kritik**) $\rightarrow$ Baz riske $+45\%$ eklenir. Şiddetli bir manyetik kırılma patlaması neredeyse kesinleşmiştir.
    *   Eğer $T_{evrim} > 0.1$ ise: (**Büyüme Eğilimi**) $\rightarrow$ Baz riske $+25\%$ eklenir. İstikrarlı büyüme devam etmektedir, fırtına riski makuldür.
    *   Eğer $T_{evrim} < -0.1$ ise: (**Sönümlenme**) $\rightarrow$ Leke büzüşmektedir. Leke toplam enerjisini kaybetmeye başladığı için patlama riski drastik şekilde düşer. Toplam risk puanından $-20\%$ çıkartılır (Fakat güvenlik marjı olarak olasılık skoru %5'in altına düşürülmez).

Ekrana yansıyan `% Oran` ve alt metnindeki `Dinamik Eğilim Stringi` tamamen bu yapısal **tüm zamanların (API veri geçmişinin)** şeffaf gelişim formülünün çıktısıdır. Herhangi bir yapay tahmin yürütmez; fiziksel olarak tarihsel periyotta dinamik büyüyen veya kararsızlaşan genel leke gruplarına dayalı saf matematiksel bir otopsidir.
