"use client";

import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import axios from "axios";
import { format, subDays, differenceInDays } from "date-fns";
import { 
  Search, Navigation, Activity, Sun, AlertTriangle, ShieldCheck, Info, Flame, Target, CalendarDays, Loader2, Zap, Wind, Radio
} from "lucide-react";

// Dynamically import ThreeGlobeComponent to disable SSR
const ThreeGlobeComponent = dynamic(() => import("../components/ThreeGlobeComponent"), { ssr: false });

export default function AppInterface() {
  const [mapCenter, setMapCenter] = useState<[number, number]>([39.9207, 32.8540]);
  const [searchQuery, setSearchQuery] = useState("");
  const [geoLoading, setGeoLoading] = useState(false);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [locationName, setLocationName] = useState<string>("Ankara, Türkiye");
  const [centerVersion, setCenterVersion] = useState(0);
  
  // Modals Data Variables
  const [currentKp, setCurrentKp] = useState<number>(0);
  const [latestCME, setLatestCME] = useState<any>(null);
  const [earthDirectedProbability, setEarthDirectedProbability] = useState<string>("Hesaplanıyor...");
  const [flareEstimateDays, setFlareEstimateDays] = useState<string>("Analiz Ediliyor...");
  const [sunspotsActive, setSunspotsActive] = useState<number>(0);
  const [systemSafety, setSystemSafety] = useState<"Safe" | "Warning" | "Critical">("Safe");

  // Takvim Widget State
  const [selectedDate, setSelectedDate] = useState<string>(format(new Date(), "yyyy-MM-dd"));
  const [dateData, setDateData] = useState<{cme: any[], flr: any[], gst: any[], sep: any[]} | null>(null);
  const [dateLoading, setDateLoading] = useState(false);

  // ===== VERİ MOTORU — Seçilen tarihe göre GERÇEK veriler =====
  useEffect(() => {
    if (!selectedDate) return;
    const fetchAllData = async () => {
      setDateLoading(true);
      const nasaApiKey = "CTmdlV8numR97GMDkzbVtmoUg76ielOiYjnneTxf";
      const selDate = new Date(selectedDate);

      // Seçilen tarihten önceki 30 günlük gerçek veriyi çek
      const endDateStr = selectedDate;
      const startDateStr = format(subDays(selDate, 30), "yyyy-MM-dd");

      try {
        // 1. Kp Index (canlı)
        const kpRes = await axios.get("https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json");
        const kpData = kpRes.data;
        if (kpData && kpData.length > 1) {
          const kpVal = parseFloat(kpData[kpData.length - 1][1]);
          setCurrentKp(kpVal);
          if (kpVal >= 7) setSystemSafety("Critical");
          else if (kpVal >= 5) setSystemSafety("Warning");
          else setSystemSafety("Safe");
        }

        // 2. Seçilen tarih aralığı için NASA DONKI verileri (30 günlük)
        const cmeRes = await axios.get(`https://api.nasa.gov/DONKI/CME?startDate=${startDateStr}&endDate=${endDateStr}&api_key=${nasaApiKey}`);
        const cmeData = cmeRes.data || [];
        const flrRes = await axios.get(`https://api.nasa.gov/DONKI/FLR?startDate=${startDateStr}&endDate=${endDateStr}&api_key=${nasaApiKey}`);
        const flrData = flrRes.data || [];

        // ===== ŞOK DALGASI ANALİZİ (Gerçek Verilerle) =====
        if (flrData.length > 0) {
           const lambdaDaily = flrData.length / 30;
           const latestFlare = new Date(flrData[flrData.length - 1].beginTime);
           const daysSinceLast = Math.max(0, differenceInDays(selDate, latestFlare));
           const meanInterval = lambdaDaily > 0 ? Math.round(1 / lambdaDaily) : 99;
           const nextExpected = Math.max(0, meanInterval - daysSinceLast);

           setFlareEstimateDays(`${nextExpected} Gün (${flrData.length} flare/30gün)`);

           // Aktif güneş lekesi bölgeleri
           const regions = new Set<string>();
           flrData.forEach((f: any) => { if (f.sourceLocation) regions.add(f.sourceLocation.substring(0,3)) });
           setSunspotsActive(regions.size);
        } else {
           setFlareEstimateDays("Son 30 günde patlama yok");
           setSunspotsActive(0);
        }

        // ===== DÜNYA ÇARPIŞMA ANALİZİ (Gerçek CME Verileriyle) =====
        if (cmeData.length > 0) {
          const latest = cmeData[cmeData.length - 1];
          setLatestCME(latest);
          let earthDirCount = 0;
          cmeData.forEach((item: any) => {
            if (item.cmeAnalyses) {
              item.cmeAnalyses.forEach((a: any) => {
                if (a.isEarthDirected) earthDirCount++;
              });
            }
          });
          const earthDirRate = Math.round((earthDirCount / cmeData.length) * 100);
          setEarthDirectedProbability(
            earthDirCount > 0
              ? `${earthDirRate}% (${earthDirCount}/${cmeData.length} CME)`
              : "0% (Sıfır İhtimal)"
          );
        } else {
          setEarthDirectedProbability("0% (Veri Yok)");
          setLatestCME(null);
        }

        // ===== TAKVİM WİDGET: Seçilen günün detaylı verileri =====
        const [cmeDay, flrDay, gstDay, sepDay] = await Promise.allSettled([
          axios.get(`https://api.nasa.gov/DONKI/CME?startDate=${selectedDate}&endDate=${selectedDate}&api_key=${nasaApiKey}`),
          axios.get(`https://api.nasa.gov/DONKI/FLR?startDate=${selectedDate}&endDate=${selectedDate}&api_key=${nasaApiKey}`),
          axios.get(`https://api.nasa.gov/DONKI/GST?startDate=${selectedDate}&endDate=${selectedDate}&api_key=${nasaApiKey}`),
          axios.get(`https://api.nasa.gov/DONKI/SEP?startDate=${selectedDate}&endDate=${selectedDate}&api_key=${nasaApiKey}`),
        ]);
        setDateData({
          cme: cmeDay.status === 'fulfilled' ? (cmeDay.value.data || []) : [],
          flr: flrDay.status === 'fulfilled' ? (flrDay.value.data || []) : [],
          gst: gstDay.status === 'fulfilled' ? (gstDay.value.data || []) : [],
          sep: sepDay.status === 'fulfilled' ? (sepDay.value.data || []) : [],
        });

      } catch (err) {
        console.error("Data fetch error", err);
      } finally {
        setDateLoading(false);
      }
    };
    fetchAllData();
  }, [selectedDate]);


  // Handle Search
  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setGeoLoading(true);
    try {
      const res = await axios.get(`https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=tr&countrycodes=&q=${encodeURIComponent(searchQuery)}`);
      if (res.data && res.data.length > 0) {
        const result = res.data[0];
        setMapCenter([parseFloat(result.lat), parseFloat(result.lon)]);
        setLocationName(result.display_name.split(',')[0]);
        setCenterVersion(v => v + 1); // Force globe re-trigger
      } else {
        alert("Konum bulunamadı!");
      }
    } catch(err) {
      console.error("Geocoding failed", err);
    } finally {
      setGeoLoading(false);
    }
  };

  const calculateLocalizedRisk = () => {
    const lat = Math.abs(mapCenter[0]);
    if (currentKp >= 9) return "Kritik Risk - Sistem Çöküşü (Tüm Enlemler)";
    if (currentKp >= 7) {
      return lat >= 40 ? "GPS ve Ağ Kesintisi. Yüksek Riskli Bölge!" : "Sistemler büyük ihtimalle dayanacaktır.";
    }
    if (currentKp >= 5) {
      return lat >= 60 ? "Geomanyetik Fırtına: Aurora Gözlemi Olası" : "Bölge Güvende (Düşük Kp Etkisi)";
    }
    return "Uzay Hava Durumu Stabil. Taranan Bölge Güvende.";
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden font-sans antialiased text-white selection:bg-green-500/30">
      
      {/* 3D GLOBE ENGINE LAYER */}
      <div className="absolute inset-0 z-0">
        <ThreeGlobeComponent 
          center={mapCenter} 
          showHeatmap={showHeatmap} 
          locationName={locationName}
          centerVersion={centerVersion}
          onGlobeClick={(lat, lng) => {
             setMapCenter([lat, lng]);
             setLocationName(`Lat: ${lat.toFixed(2)}, Lng: ${lng.toFixed(2)}`);
             setCenterVersion(v => v + 1);
          }} 
        />
      </div>

      {/* Floating UI Elements (Apple VisionOS Style) */}
      <div className="absolute inset-0 pointer-events-none z-10 flex flex-col md:flex-row justify-between p-4 md:p-8 gap-6 h-full">

        {/* LEFT COLUMN: Search & Action Details */}
        <div className="pointer-events-auto flex flex-col gap-6 w-full md:w-[380px] h-max max-h-full">
          
          {/* Top Left: Search & Coordinate Panel */}
          <div className="bg-black/30 backdrop-blur-2xl border border-white/10 p-5 rounded-3xl shadow-2xl flex flex-col gap-4 group hover:bg-black/40 transition-all duration-500">
            <h2 className="text-white/50 text-[10px] uppercase font-bold tracking-widest flex items-center gap-2">
               <Navigation className="w-3 h-3" /> Yörünge Hedefleme Kiti
            </h2>
            
            <form onSubmit={handleSearch} className="relative flex items-center">
              <Search className="absolute left-4 w-4 h-4 text-white/50" />
              <input 
                 type="text" 
                 placeholder="Gezegen yüzeyinde arama yap..."
                 value={searchQuery}
                 onChange={(e) => setSearchQuery(e.target.value)}
                 className="w-full bg-white/5 border border-white/10 rounded-2xl py-3 pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all font-light placeholder:text-white/30 text-white"
              />
              <button type="submit" disabled={geoLoading} className="absolute right-2 px-3 py-1 bg-white/10 hover:bg-white/20 rounded-xl text-xs font-medium backdrop-blur-md transition-all">
                {geoLoading ? "..." : "Bul"}
              </button>
            </form>

            <div className="flex gap-3">
               <div className="flex-1 bg-white/5 border border-white/10 rounded-2xl p-3 flex flex-col">
                 <span className="text-white/30 text-[9px] uppercase font-bold mb-1">Enlem (X)</span>
                 <input 
                   type="number" step="any"
                   value={mapCenter[0]} 
                   onChange={(e) => setMapCenter([parseFloat(e.target.value) || 0, mapCenter[1]])}
                   className="bg-transparent text-sm w-full outline-none font-mono text-white tracking-widest"
                 />
               </div>
               <div className="flex-1 bg-white/5 border border-white/10 rounded-2xl p-3 flex flex-col">
                 <span className="text-white/30 text-[9px] uppercase font-bold mb-1">Boylam (Y)</span>
                 <input 
                   type="number" step="any"
                   value={mapCenter[1]} 
                   onChange={(e) => setMapCenter([mapCenter[0], parseFloat(e.target.value) || 0])}
                   className="bg-transparent text-sm w-full outline-none font-mono text-white tracking-widest"
                 />
               </div>
            </div>
          </div>

          {/* Middle Left: Analysis Panel */}
          <div className="bg-black/30 backdrop-blur-2xl border border-white/10 p-6 rounded-3xl shadow-2xl flex flex-col gap-5 flex-1 overflow-y-auto custom-scrollbar group hover:bg-black/40 transition-all duration-500">
            <h2 className="text-white/50 text-[10px] uppercase font-bold tracking-widest flex items-center gap-2">
               <Info className="w-3 h-3" /> Astronomik Bölge Açıklaması
            </h2>

            <div>
              <div className="text-3xl font-light tracking-tight mb-1 flex items-center justify-between">
                <span>RİSK ANALİZİ</span>
                <span className="px-3 py-1 rounded-full bg-white/10 text-xs font-mono backdrop-blur-md border border-white/10 flex items-center gap-2">
                   <Activity className="w-3 h-3 text-[#0a84ff]" /> Kp {currentKp.toFixed(2)}
                </span>
              </div>
              <p className={`text-base font-medium mt-3 ${
                   currentKp >= 7 ? 'text-red-400' : 'text-green-400'
              }`}>{calculateLocalizedRisk()}</p>
            </div>

            <div className="bg-white/5 rounded-2xl p-4 border border-white/5 relative overflow-hidden">
               <div className="absolute top-0 right-0 w-24 h-24 bg-[#0a84ff]/20 blur-2xl rounded-full" />
               <span className="text-[10px] text-white/40 uppercase font-bold block mb-2">NASA DONKI Sentezi</span>
               <p className="text-xs text-white/70 leading-relaxed font-light">
                 {latestCME 
                   ? `Bölgeden tespit edilen gezegensel şok dalgası bilimsel günlüğü: ${latestCME.note}` 
                   : 'Gezegenimizi tehdit eden masif bir bulut gözlenmedi. Radyo iletişim kanalları bu enlemde temiz.'}
               </p>
            </div>

            <div className="mt-auto grid grid-cols-2 gap-3 pt-4 border-t border-white/5">
                <div className="flex flex-col">
                  <span className="text-[9px] text-white/30 uppercase font-bold tracking-widest">Global Kesinti Riski</span>
                  <span className="text-xl font-light text-white">{currentKp >= 7 ? 'Yüksek' : 'Düşük'}</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[9px] text-white/30 uppercase font-bold tracking-widest">Sistem Durumu</span>
                  <span className={`text-xl font-light flex items-center gap-2 ${systemSafety === 'Safe' ? 'text-green-500' : 'text-red-500'}`}>
                    {systemSafety === 'Safe' ? <ShieldCheck className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                    {systemSafety}
                  </span>
                </div>
            </div>
          </div>
          
          {/* Settings / Heatmap Toggle (Added based on user request) */}
          <button 
            onClick={() => setShowHeatmap(!showHeatmap)}
            className={`w-full backdrop-blur-2xl border p-4 rounded-2xl flex items-center justify-between transition-all duration-300 font-medium ${
              showHeatmap 
                ? 'bg-[#0a84ff]/20 border-[#0a84ff]/50 shadow-[0_0_20px_rgba(10,132,255,0.3)] text-white' 
                : 'bg-black/30 border-white/10 text-white/70 hover:bg-black/50 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3">
              <Flame className={`w-5 h-5 ${showHeatmap ? 'text-red-500 animate-pulse' : 'text-white/40'}`} />
              Küresel Etki Haritasını {showHeatmap ? 'Kapat' : 'Aç'}
            </span>
            <div className={`w-10 h-6 rounded-full p-1 transition-all ${showHeatmap ? 'bg-[#0a84ff]' : 'bg-white/10'}`}>
               <div className={`w-4 h-4 bg-white rounded-full transition-transform ${showHeatmap ? 'translate-x-4' : 'translate-x-0'}`} />
            </div>
          </button>
        </div>

        {/* RIGHT COLUMN: Sun Data (sabit) + Calendar (scroll) */}
        <div className="pointer-events-auto flex flex-col gap-4 w-full md:w-[340px] max-h-full">
          
          {/* Güneş Sensörleri Widget — SABIT (küçülmez) */}
          <div className="flex-shrink-0 bg-black/30 backdrop-blur-2xl border border-white/10 p-5 rounded-3xl shadow-2xl relative overflow-hidden group hover:bg-black/40 transition-all duration-500">
            <div className="absolute top-[-50px] right-[-50px] w-[150px] h-[150px] bg-orange-600/20 blur-3xl rounded-full z-0 pointer-events-none" />
            
            <h2 className="text-white/50 text-[10px] uppercase font-bold tracking-widest flex items-center gap-2 relative z-10 mb-6 border-b border-white/10 pb-3">
               <Sun className="w-3 h-3 text-orange-400" /> Merkezi Yıldız Sensörleri
            </h2>

            <div className="relative z-10 flex flex-col gap-6">
               
               <div className="bg-white/5 rounded-2xl p-4 border border-white/5">
                 <span className="text-white/40 text-[10px] uppercase font-bold block mb-1">Güneş Leke Kümesi (Aktif Alan)</span>
                 <div className="flex items-center gap-3">
                   <div className="flex -space-x-2">
                      <div className="w-8 h-8 rounded-full bg-orange-900/50 border border-orange-500/30 flex items-center justify-center shadow-[0_0_10px_rgba(249,115,22,0.5)]" />
                      <div className="w-8 h-8 rounded-full bg-orange-800/30 border border-orange-500/10 flex items-center justify-center backdrop-blur-sm" />
                   </div>
                   <span className="text-xl font-light text-white tracking-widest">{sunspotsActive} <span className="text-sm text-white/50">Leke</span></span>
                 </div>
               </div>

               <div className="flex flex-col gap-1">
                 <span className="text-white/40 text-[10px] uppercase font-bold block">Muhtemel Şok Dalgası Beklentisi</span>
                 <p className="text-2xl font-light text-white tracking-tight">{flareEstimateDays}</p>
                 <span className="text-[10px] font-mono text-orange-300/60 mt-1 uppercase tracking-widest leading-relaxed">Derin uzay frekans analizinden elde edilen tahmini süre</span>
               </div>

               <div className="h-[1px] w-full bg-gradient-to-r from-white/20 to-transparent" />

               <div className="flex flex-col gap-1">
                 <span className="text-white/40 text-[10px] uppercase font-bold block flex items-center gap-2">
                   Dünya Çarpışma Probabilitesi
                 </span>
                 <div className="flex items-baseline gap-2">
                   <p className={`text-4xl font-light tracking-tighter ${earthDirectedProbability.startsWith('100') ? 'text-red-500 shadow-[0_0_20px_rgba(239,68,68,0.3)]' : 'text-[#0a84ff]'}`}>
                     {earthDirectedProbability.split(" ")[0]}
                   </p>
                   <span className="text-[10px] font-mono text-white/50 tracking-widest uppercase">{earthDirectedProbability.substring(earthDirectedProbability.indexOf(' ')+1)}</span>
                 </div>
               </div>
               
            </div>
          </div>

          {/* ★ TAKVİM WİDGET — kendi içinde scroll */}
          <div className="flex-1 min-h-0 bg-black/30 backdrop-blur-2xl border border-white/10 rounded-3xl shadow-2xl relative overflow-hidden group hover:bg-black/40 transition-all duration-500 flex flex-col">
            <div className="absolute bottom-[-40px] left-[-40px] w-[120px] h-[120px] bg-purple-600/20 blur-3xl rounded-full z-0 pointer-events-none" />
            
            <h2 className="flex-shrink-0 text-white/50 text-[10px] uppercase font-bold tracking-widest flex items-center gap-2 relative z-10 mb-3 border-b border-white/10 pb-3 px-5 pt-5">
               <CalendarDays className="w-3 h-3 text-purple-400" /> Zaman Makinesi — Tarih Bazlı Veri Çekici
            </h2>

            <div className="relative z-10 flex flex-col gap-4 overflow-y-auto custom-scrollbar px-5 pb-5 flex-1 min-h-0">
              {/* Tarih Seçici */}
              <input
                type="date"
                value={selectedDate}
                max={format(new Date(), 'yyyy-MM-dd')}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-2xl py-3 px-4 text-sm text-white font-mono focus:outline-none focus:ring-2 focus:ring-purple-500/50 transition-all cursor-pointer [color-scheme:dark]"
              />

              {/* Yükleniyor */}
              {dateLoading && (
                <div className="flex items-center justify-center gap-2 py-4 text-white/50 text-sm">
                  <Loader2 className="w-4 h-4 animate-spin" /> Veriler Çekiliyor...
                </div>
              )}

              {/* Sonuçlar */}
              {dateData && !dateLoading && (
                <div className="flex flex-col gap-3">
                  
                  {/* CME */}
                  <div className="bg-white/5 rounded-2xl p-3 border border-white/5">
                    <div className="flex items-center gap-2 mb-2">
                      <Wind className="w-3.5 h-3.5 text-blue-400" />
                      <span className="text-white/50 text-[10px] uppercase font-bold">CME (Koronal Kütle Atımı)</span>
                      <span className={`ml-auto text-xs font-mono px-2 py-0.5 rounded-full ${dateData.cme.length > 0 ? 'bg-red-500/20 text-red-400' : 'bg-green-500/20 text-green-400'}`}>
                        {dateData.cme.length} Olay
                      </span>
                    </div>
                    {dateData.cme.length > 0 ? dateData.cme.slice(0, 3).map((c: any, i: number) => (
                      <p key={i} className="text-[11px] text-white/60 leading-relaxed mb-1 border-l-2 border-blue-500/30 pl-2">
                        {c.note?.substring(0, 120) || 'Detay mevcut değil'}...
                      </p>
                    )) : <p className="text-[11px] text-white/30">Bu tarihte CME gözlenmedi.</p>}
                  </div>

                  {/* FLR */}
                  <div className="bg-white/5 rounded-2xl p-3 border border-white/5">
                    <div className="flex items-center gap-2 mb-2">
                      <Zap className="w-3.5 h-3.5 text-yellow-400" />
                      <span className="text-white/50 text-[10px] uppercase font-bold">Güneş Patlaması (Flare)</span>
                      <span className={`ml-auto text-xs font-mono px-2 py-0.5 rounded-full ${dateData.flr.length > 0 ? 'bg-orange-500/20 text-orange-400' : 'bg-green-500/20 text-green-400'}`}>
                        {dateData.flr.length} Olay
                      </span>
                    </div>
                    {dateData.flr.length > 0 ? dateData.flr.slice(0, 3).map((f: any, i: number) => (
                      <div key={i} className="flex items-center gap-2 mb-1">
                        <span className="text-xs font-mono text-yellow-300 bg-yellow-500/10 px-2 py-0.5 rounded-lg">{f.classType || '?'}</span>
                        <span className="text-[11px] text-white/50">{f.sourceLocation || 'Bilinmiyor'}</span>
                        <span className="text-[10px] text-white/30 ml-auto">{f.beginTime?.substring(11, 16) || ''}</span>
                      </div>
                    )) : <p className="text-[11px] text-white/30">Bu tarihte patlama kaydedilmedi.</p>}
                  </div>

                  {/* GST */}
                  <div className="bg-white/5 rounded-2xl p-3 border border-white/5">
                    <div className="flex items-center gap-2 mb-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
                      <span className="text-white/50 text-[10px] uppercase font-bold">Jeomanyetik Fırtına</span>
                      <span className={`ml-auto text-xs font-mono px-2 py-0.5 rounded-full ${dateData.gst.length > 0 ? 'bg-red-500/20 text-red-400' : 'bg-green-500/20 text-green-400'}`}>
                        {dateData.gst.length} Olay
                      </span>
                    </div>
                    {dateData.gst.length > 0 ? dateData.gst.slice(0, 2).map((g: any, i: number) => (
                      <p key={i} className="text-[11px] text-white/60 leading-relaxed mb-1 border-l-2 border-red-500/30 pl-2">
                        Kp Indexi: {g.allKpIndex?.[0]?.kpIndex || '?'} — {g.link ? 'Detaylı rapor mevcut' : 'Ek veri yok'}
                      </p>
                    )) : <p className="text-[11px] text-white/30">Bu tarihte fırtına kaydedilmedi.</p>}
                  </div>

                  {/* SEP */}
                  <div className="bg-white/5 rounded-2xl p-3 border border-white/5">
                    <div className="flex items-center gap-2 mb-2">
                      <Radio className="w-3.5 h-3.5 text-cyan-400" />
                      <span className="text-white/50 text-[10px] uppercase font-bold">Güneş Enerjik Parçacık</span>
                      <span className={`ml-auto text-xs font-mono px-2 py-0.5 rounded-full ${dateData.sep.length > 0 ? 'bg-cyan-500/20 text-cyan-400' : 'bg-green-500/20 text-green-400'}`}>
                        {dateData.sep.length} Olay
                      </span>
                    </div>
                    {dateData.sep.length > 0 ? dateData.sep.slice(0, 2).map((s: any, i: number) => (
                      <p key={i} className="text-[11px] text-white/60 leading-relaxed mb-1 border-l-2 border-cyan-500/30 pl-2">
                        {s.instruments?.[0]?.displayName || 'Uydu'}: Olay tespit edildi
                      </p>
                    )) : <p className="text-[11px] text-white/30">Bu tarihte SEP olayı yok.</p>}
                  </div>

                  {/* Toplam Özet */}
                  <div className="bg-gradient-to-r from-purple-500/10 to-blue-500/10 border border-purple-500/20 rounded-2xl p-3 text-center">
                    <span className="text-[10px] text-white/40 uppercase font-bold block mb-1">Günlük Toplam Olay</span>
                    <span className="text-2xl font-light text-white">
                      {(dateData.cme.length + dateData.flr.length + dateData.gst.length + dateData.sep.length)}
                    </span>
                    <span className="text-sm text-white/40 ml-2">tespit</span>
                  </div>
                </div>
              )}
            </div>
          </div>
          
        </div>

      </div>

    </div>
  );
}
