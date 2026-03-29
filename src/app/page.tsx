"use client";

import { useState, useEffect, useMemo } from "react";
import dynamic from "next/dynamic";
import axios from "axios";
import { format, subDays } from "date-fns";
import {
  Search, Navigation, Activity, Sun, AlertTriangle, ShieldCheck, Info, Flame, Cpu, Calendar
} from "lucide-react";
const ThreeGlobeComponent = dynamic(() => import("../components/ThreeGlobeComponent"), { ssr: false });

export default function AppInterface() {
  const [mapCenter, setMapCenter] = useState<[number, number]>([39.9207, 32.8540]);
  const [searchQuery, setSearchQuery] = useState("");
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [geoLoading, setGeoLoading] = useState(false);
  const [activeLayer, setActiveLayer] = useState<"none" | "aurora" | "sep" | "gic">("none");
  const [isLayerMenuOpen, setIsLayerMenuOpen] = useState(false);
  const [locationName, setLocationName] = useState<string>("Ankara, Türkiye");
  const [centerVersion, setCenterVersion] = useState(0);
  const [currentKp, setCurrentKp] = useState<number>(0);
  const [systemSafety, setSystemSafety] = useState<"Safe" | "Warning" | "Critical">("Safe");
  const [selectedDate, setSelectedDate] = useState<string>(format(new Date(), "yyyy-MM-dd"));
  const [currentHour, setCurrentHour] = useState<number>(new Date().getUTCHours());
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [isActionPlanOpen, setIsActionPlanOpen] = useState(false);

  const [kpCache, setKpCache] = useState<any[]>([]);
  const [allRegionsCache, setAllRegionsCache] = useState<any[]>([]);
  const [solarSummary, setSolarSummary] = useState<{
    totalArea: number;
    totalSpots: number;
    highestMagClass: string;
    threatScore: number;
    riskLevel: string;
    riskColor: string;
    regionCount: number;
  } | null>(null);

  const [cmePrediction, setCmePrediction] = useState<{
    probability: number;
    trendStr: string;
    evolutionTrend: number;
    totalDays: number;
    flareClass: string;
  } | null>(null);
  const [simBx, setSimBx] = useState<number>(0);
  const [simBy, setSimBy] = useState<number>(0);
  const [simBz, setSimBz] = useState<number>(0);
  const [simulatedKp, setSimulatedKp] = useState<number>(0);
  const [simHelicity, setSimHelicity] = useState<"CW" | "CCW">("CW");
  const [heatmapData, setHeatmapData] = useState<Uint8Array | null>(null);
  const localRiskIntensity = useMemo(() => {
    if (activeLayer === "none" || !heatmapData) return 0;
    
    const lat = mapCenter[0];
    const lng = mapCenter[1];
    let y = Math.round(((90 - lat) / 180) * 1024);
    let x = Math.round(((lng + 180) / 360) * 2048);
    y = Math.max(0, Math.min(1023, y));
    x = Math.max(0, Math.min(2047, x));

    return heatmapData[y * 2048 + x] || 0;
  }, [mapCenter, activeLayer, heatmapData]);
  const regionalRiskData = useMemo(() => {
    if (activeLayer === "none") return null;

    let level = "Normal";
    let color = "text-white/50";
    let bgColor = "bg-white/5";
    let borderColor = "border-white/10";

    const t = localRiskIntensity / 255;

    if (t >= 0.85) {
      level = "KR\u0130T\u0130K DERECE (KIRMIZI ÇEKİRDEK)";
      color = "text-red-500";
      bgColor = "bg-red-500/10";
      borderColor = "border-red-500/30";
    } else if (t >= 0.65) {
      level = "YÜKSEK RİSK (TURUNCU)";
      color = "text-orange-500";
      bgColor = "bg-orange-500/10";
      borderColor = "border-orange-500/30";
    } else if (t >= 0.45) {
      level = "DİKKAT (SARI)";
      color = "text-yellow-400";
      bgColor = "bg-yellow-500/10";
      borderColor = "border-yellow-500/30";
    } else if (t >= 0.25) {
      level = "ORTA ŞİDDET (YEŞİL)";
      color = "text-[#34d399]";
      bgColor = "bg-[#34d399]/10";
      borderColor = "border-[#34d399]/30";
    } else if (t >= 0.05) {
      level = "ETKİ SINIRI (MAVİ/TURKUAZ)";
      color = "text-cyan-400";
      bgColor = "bg-cyan-500/10";
      borderColor = "border-cyan-500/30";
    }

    let threats: string[] = [];
    let actions: string[] = [];

    if (t >= 0.05) {
      if (activeLayer === "aurora") {
        threats.push("Bölgesel iyonosferik ısınma ve zayıf statik radyo parazitleri.");
        actions.push("Radyo ve haberleşme operatörleri sinyal/gürültü oranındaki ufak düşüşlere karşı bilgilendirilmeli.");
        
        if (t >= 0.25) {
          threats.push("Geceleri çıplak gözle görsel kutup ışıkları (Aurora) şöleni şansı.");
          threats.push("Yüksek Frekans (HF) radyo iletişim kesintileri.");
          actions.push("Havacılık sektörü, kutup rotalarındaki zayıf HF iletişim kilitlenmelerine karşı UHF/VHF sistemlerini yedeklemeli.");
        }
        if (t >= 0.45) {
          threats.push("Alçak Dünya Yörüngesi (LEO) uydularında artan sürüklenme (drag).");
          actions.push("Uydu operatörleri yörünge düzeltme (station-keeping) manevralarını hesaplamalı.");
        }
        if (t >= 0.85) {
          threats.push("Devasa HF kararması, amatör telsiz/iletişim altyapısı çöküşü.");
          actions.push("Acil durum uydu internet (Starlink vb.) altyapılarına geçiş protokolü başlatılmalı.");
          actions.push("Havacılıkta kutup rotaları derhal iptal edilerek, ekvatoral rotalara kaydırılmalı.");
        }
      } else if (activeLayer === "sep") {
        threats.push("Uydu telemetrilerinde ve sensör okumalarında hafif anormallikler.");
        actions.push("Gözlem ve meteoroloji uydularındaki okuma anomalileri tolere edilmeli.");
        if (t >= 0.25) {
          threats.push("Havacılık okyanus rotalarında kısa dalga (PCA) sinyal yutulması.");
          actions.push("Küresel Navigasyon (GNSS) verilerindeki sapmalara karşı uyarılarda bulunulmalı.");
        }
        if (t >= 0.45) {
          threats.push("Yolcu uçakları ve sivil havacılık için ölümcül radyasyon riski.");
          threats.push("GPS uydularında santimetre/metre bazlı devasa navigasyon şaşmaları.");
          actions.push("Astronotlar harici görevleri (EVA) durdurmalı ve radyasyon panasına geçmeli.");
          actions.push("Hassas otonom navigasyon sistemleri manuel kontrole devredilmeli.");
        }
        if (t >= 0.85) {
          threats.push("Araç ve uydu CPU'larında donanımsal mantık devresi (SEU) çöküşü.");
          actions.push("Hayati uzay araçlarında gereksiz donanım devreden çıkarılıp, 'Safe Mode' (Güvenli Mod) aktif edilmeli.");
        }
      } else if (activeLayer === "gic") {
        threats.push("Yeraltı iletkenlerinde ufak zemin akımları (GIC) sızıntısı.");
        actions.push("Şebeke operatörleri yüksek gerilim hatlarındaki voltaj dalgalanmalarını izlemeli.");
        if (t >= 0.25) {
          threats.push("Kıtasal enerji nakil hatlarında istenmeyen ekstra akım indüklenmesi.");
          actions.push("Kompanzasyon sistemleri (SVC, STATCOM) reaktif gücü dengelemek üzere hazır beklemede olmalı.");
        }
        if (t >= 0.45) {
          threats.push("Şebeke transformatörlerinde çekirdek doyması, reaktif güç kaybı.");
          actions.push("Kritik endüstriyel tesisler şebekeden izole edilerek dizel/UPS yedeklemelerine geçmeyi değerlendirmeli.");
          actions.push("Aşırı yüklenen trafoların yükü bölgesel olarak paylaştırılmalı.");
        }
        if (t >= 0.85) {
          threats.push("Trafolarda izolasyon erimesi ve geniş çaplı kıtasal karartma (Blackout).");
          actions.push("Karartma (Blackout) riski için şebekenin hassas bölgeleri kontrollü olarak offline duruma getirilmeli (Load Shedding).");
          actions.push("Acil durum jeneratörleri, hastaneler ve iletişim noktaları tam bağımsız güce alınmalı.");
        }
      }
    }

    return { level, color, bgColor, borderColor, threats, actions, intensity: localRiskIntensity, tValue: t };
  }, [localRiskIntensity, activeLayer]);

  const [srsDate, setSrsDate] = useState<string>("Yükleniyor...");
  const calculateScoreForDate = (regions: any[], targetDate: string) => {
    const dateRegions = regions.filter((r: any) => r.observed_date === targetDate);
    if (dateRegions.length === 0) return null;

    let totalArea = 0;
    let totalSpots = 0;
    let highestMagClass = "A";
    let maxMagWeight = 0;
    let threatScore = 0;

    dateRegions.forEach((reg: any) => {
      const area = reg.area || 0;
      totalArea += area;
      totalSpots += (reg.number_spots || 0);

      const mc = reg.mag_class || "A";
      let w = 1;
      if (mc === "B" || mc === "Beta") w = 2;
      else if (mc === "BG" || mc === "Beta-Gamma") w = 5;
      else if (mc.includes("D") || mc.includes("Delta")) w = 10;

      if (w > maxMagWeight) {
        maxMagWeight = w;
        highestMagClass = mc;
      }
      threatScore += ((area / 50) + ((reg.number_spots || 0) / 2)) * w;
    });

    return {
      totalArea,
      totalSpots,
      highestMagClass,
      threatScore: Math.round(threatScore),
      regionCount: dateRegions.length,
    };
  };
  useEffect(() => {
    const fetchInitialData = async () => {
      setDataLoading(true);
      try {
        const kpRes = await axios.get("https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json");
        const kpData = kpRes.data;
        if (kpData && kpData.length > 1) {
          setKpCache(kpData.slice(1));
        }
        const srsRes = await axios.get("https://services.swpc.noaa.gov/json/solar_regions.json");
        const allRegions: any[] = srsRes.data || [];
        setAllRegionsCache(allRegions);
        const dateSet = new Set<string>();
        allRegions.forEach((r: any) => { if (r.observed_date) dateSet.add(r.observed_date); });
        const sortedDates = Array.from(dateSet).sort().reverse();
        setAvailableDates(sortedDates);
        if (sortedDates.length > 0) {
          setSelectedDate(sortedDates[0]);
        }
      } catch (err) {
        console.error("Initial data fetch error", err);
      } finally {
        setDataLoading(false);
      }
    };
    fetchInitialData();
  }, []);
  useEffect(() => {
    if (allRegionsCache.length === 0 || !selectedDate) return;

    const result = calculateScoreForDate(allRegionsCache, selectedDate);
    if (!result) {
      setSolarSummary(null);
      setCmePrediction(null);
      setSrsDate(selectedDate);
      return;
    }

    setSrsDate(selectedDate);
    let dayKp = 0;
    if (kpCache.length > 0) {
      const todayKps = kpCache.filter((row: any) => typeof row[0] === "string" && row[0].startsWith(selectedDate));
      if (todayKps.length > 0) {
        dayKp = Math.max(...todayKps.map((row: any) => parseFloat(row[1]) || 0));
      }
    }
    setCurrentKp(dayKp);
    if (dayKp >= 7) setSystemSafety("Critical");
    else if (dayKp >= 5) setSystemSafety("Warning");
    else setSystemSafety("Safe");

    let riskLevel = "Stabil";
    let riskColor = "text-green-400";
    if (result.threatScore >= 200) { riskLevel = "Ekstrem (CME Beklentisi Yüksek)"; riskColor = "text-purple-400"; }
    else if (result.threatScore >= 100) { riskLevel = "Kritik (Şiddetli)"; riskColor = "text-red-400"; }
    else if (result.threatScore >= 40) { riskLevel = "Uyarı (Orta Düzey)"; riskColor = "text-orange-400"; }

    setSolarSummary({
      totalArea: result.totalArea,
      totalSpots: result.totalSpots,
      highestMagClass: result.highestMagClass,
      threatScore: result.threatScore,
      riskLevel,
      riskColor,
      regionCount: result.regionCount,
    });
    const latestDate = availableDates[0] || selectedDate;
    const latestResult = calculateScoreForDate(allRegionsCache, latestDate);

    const pastDates = availableDates.filter(d => d <= latestDate).sort().reverse();
    const totalDaysAvailable = pastDates.length;

    let baseScore = latestResult?.threatScore ?? 0;
    if (totalDaysAvailable > 1) {
      const oldestDateStr = pastDates[pastDates.length - 1];
      baseScore = calculateScoreForDate(allRegionsCache, oldestDateStr)?.threatScore ?? baseScore;
    }

    const currentScore = latestResult?.threatScore ?? 0;
    const evolutionTrend = baseScore > 0 ? ((currentScore - baseScore) / baseScore) : 0;

    let cmeProbability = Math.min(40, (currentScore / 250) * 40);
    if (evolutionTrend > 0.5) cmeProbability += 45;
    else if (evolutionTrend > 0.2) cmeProbability += 25;
    else if (evolutionTrend < -0.1) cmeProbability = Math.max(5, cmeProbability - 20);
    cmeProbability = Math.round(Math.min(99, Math.max(1, cmeProbability)));

    let trendStr = "Stabil";
    if (evolutionTrend > 0.5) trendStr = "Hızlı Büyüme (Kritik)";
    else if (evolutionTrend > 0.1) trendStr = "Büyüme Eğilimi";
    else if (evolutionTrend < -0.1) trendStr = "Sönümlenme";

    let flareClass = "C-Sınıfı";
    const maxMag = latestResult?.highestMagClass || "";
    const totalAr = latestResult?.totalArea || 0;

    if (maxMag.includes("D") || maxMag.includes("Delta")) {
      flareClass = totalAr > 500 ? "X-Sınıfı+" : "X-Sınıfı";
    } else if (maxMag.includes("BG") || maxMag.includes("Beta-Gamma")) {
      flareClass = totalAr > 300 ? "M-Sınıfı+" : "M-Sınıfı";
    } else if (maxMag.includes("B") || maxMag.includes("Beta")) {
      flareClass = "C-Sınıfı";
    }

    setCmePrediction({ probability: cmeProbability, trendStr, evolutionTrend, totalDays: totalDaysAvailable, flareClass });
  }, [selectedDate, allRegionsCache, availableDates, kpCache]);
  useEffect(() => {
    if (!cmePrediction) return;
    let baseKp = 1;
    if (cmePrediction.flareClass.includes("X")) baseKp = 4.5;
    else if (cmePrediction.flareClass.includes("M")) baseKp = 3;
    else baseKp = 1.5;
    let bzEffect = 0;
    if (simBz > 0) {
      bzEffect = -1;
    } else if (simBz < 0) {
      bzEffect = (Math.abs(simBz) / 50) * 4.5;
    }

    let totalSimKp = (baseKp + bzEffect);
    let helicityMultiplier = 1;
    if (simBz < 0 && simHelicity === "CW") helicityMultiplier = 1.15;
    else if (simBz > 0 && simHelicity === "CCW") helicityMultiplier = 0.85;
    totalSimKp *= helicityMultiplier;
    const byEffect = (Math.abs(simBy) / 50) * (-0.3);
    totalSimKp += byEffect;
    totalSimKp = Math.max(0, Math.min(9, totalSimKp));
    setSimulatedKp(Math.round(totalSimKp * 10) / 10);
  }, [simBx, simBy, simBz, simHelicity, cmePrediction]);
  useEffect(() => {
    if (searchQuery.trim().length <= 2) {
      setSuggestions([]);
      return;
    }
    const delayDebounceFn = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await axios.get(`https://nominatim.openstreetmap.org/search?format=json&limit=5&accept-language=tr&countrycodes=&q=${encodeURIComponent(searchQuery)}`);
        setSuggestions(res.data);
      } catch (err) {
        console.error("Autocomplete failed", err);
      } finally {
        setIsSearching(false);
      }
    }, 500);

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery]);

  const selectLocation = (result: any) => {
    setMapCenter([parseFloat(result.lat), parseFloat(result.lon)]);
    setLocationName(result.display_name.split(',')[0]);
    setSearchQuery(result.display_name.split(',')[0]);
    setSuggestions([]);
    setCenterVersion(v => v + 1);
  };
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
        setCenterVersion(v => v + 1);
      } else {
        alert("Konum bulunamadı!");
      }
    } catch (err) {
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
    <div className="relative w-screen h-screen overflow-hidden font-sans antialiased text-white selection:bg-cyan-500/30">
      
      {/* 1. LAYER: 3D Globe Background */}
      <div className="absolute inset-0 z-0">
        <ThreeGlobeComponent
          center={mapCenter}
          activeLayer={activeLayer}
          simulatedKp={simulatedKp}
          currentHour={currentHour}
          locationName={locationName}
          centerVersion={centerVersion}
          onHeatmapGenerated={setHeatmapData}
          onGlobeClick={(lat, lng) => {
            setMapCenter([lat, lng]);
            setLocationName(`Lat: ${lat.toFixed(2)}, Lng: ${lng.toFixed(2)}`);
            setCenterVersion(v => v + 1);
          }}
        />
      </div>

      {/* 2. LAYER: HUD UI Overall Container */}
      <div className="absolute inset-0 pointer-events-none z-10 p-4 md:p-6 lg:p-8 flex flex-col md:flex-row justify-between gap-4 md:gap-0 overflow-y-auto md:overflow-hidden custom-scrollbar">
        
        {/* --- SOL TARAFI: Araştırma, Zaman, Simülatör, Katman --- */}
        <div className="pointer-events-auto flex flex-col gap-4 w-full md:w-[260px] lg:w-[280px] xl:w-[320px] h-auto md:max-h-full overflow-visible md:overflow-y-auto custom-scrollbar pr-0 md:pr-2 shrink-0">
          
          {/* HARİTA SEÇ: Yörünge Hedefleme Kiti */}
          <div className="bg-[#050510]/80 backdrop-blur-md border border-white/5 rounded-[12px] p-4 flex flex-col gap-4 shadow-xl">
            <h2 className="text-white/60 text-[10px] uppercase font-bold tracking-[0.15em] flex items-center gap-2">
              <Navigation className="w-3 h-3 text-white/40" /> Harita Seç: {activeLayer === 'none' ? 'Yok' : activeLayer === 'aurora' ? 'Aurora Ovali' : activeLayer === 'sep' ? 'SEP Radyasyonu' : 'GIC'}
            </h2>
            
            <div className="relative z-50">
              <form onSubmit={handleSearch} className="relative flex items-center">
                <Search className="absolute left-3 w-3 h-3 text-white/50" />
                <input
                  type="text"
                  placeholder="Gezegen yüzeyinde arama..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-transparent border border-white/20 rounded-xl py-2 pl-9 pr-12 text-xs focus:outline-none focus:border-[#0a84ff]/50 transition-all text-white placeholder:text-white/30 font-mono tracking-widest"
                />
                <button type="submit" disabled={geoLoading || isSearching} className="absolute right-1 px-3 py-1 bg-white/10 hover:bg-white/20 text-white rounded-lg text-[9px] font-bold tracking-widest transition-all">
                  {(geoLoading || isSearching) ? <div className="w-2 h-2 border border-white border-t-transparent rounded-full animate-spin" /> : "Bul"}
                </button>
              </form>
              
              {suggestions.length > 0 && (
                <div className="absolute top-full left-0 mt-2 w-full bg-black/95 backdrop-blur-3xl border border-white/10 rounded-xl overflow-hidden flex flex-col max-h-[150px] overflow-y-auto custom-scrollbar">
                  {suggestions.map((s, idx) => (
                    <div
                      key={idx}
                      onClick={() => selectLocation(s)}
                      className="px-3 py-2 cursor-pointer border-b border-white/5 last:border-0 hover:bg-[#0a84ff]/20 flex flex-col group"
                    >
                      <span className="text-[10px] font-bold text-white group-hover:text-[#0a84ff]">{s.display_name.split(',')[0]}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <div className="flex-1 bg-transparent border border-white/10 rounded-xl p-2 flex flex-col items-start">
                <span className="text-[#0a84ff]/50 text-[8px] uppercase font-bold mb-0.5 tracking-widest">Enlem (X)</span>
                <input
                  type="number" step="any"
                  value={mapCenter[0]}
                  onChange={(e) => setMapCenter([parseFloat(e.target.value) || 0, mapCenter[1]])}
                  className="bg-transparent text-xs w-full outline-none font-mono text-white tracking-widest bg-black/20 px-1 py-0.5 rounded"
                />
              </div>
              <div className="flex-1 bg-transparent border border-white/10 rounded-xl p-2 flex flex-col items-start">
                <span className="text-[#0a84ff]/50 text-[8px] uppercase font-bold mb-0.5 tracking-widest">Boylam (Y)</span>
                <input
                  type="number" step="any"
                  value={mapCenter[1]}
                  onChange={(e) => setMapCenter([mapCenter[0], parseFloat(e.target.value) || 0])}
                  className="bg-transparent text-xs w-full outline-none font-mono text-white tracking-widest bg-black/20 px-1 py-0.5 rounded"
                />
              </div>
            </div>
          </div>

          {/* TARİH SEÇİCİ */}
          <div className="bg-[#050510]/80 backdrop-blur-md border border-white/5 rounded-[12px] p-4 flex flex-col gap-4 shadow-xl">
            <h2 className="text-white/60 text-[10px] uppercase font-bold tracking-[0.15em] flex items-center gap-2">
              <Calendar className="w-3 h-3 text-white/40" /> Tarih Seçici
            </h2>
            
            <select
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full bg-transparent border border-white/20 rounded-xl py-2 px-3 text-sm text-white font-mono focus:outline-none focus:border-[#00ffcc]/50 transition-all cursor-pointer [color-scheme:dark] appearance-none tracking-widest"
            >
              {availableDates.map((d) => (
                <option key={d} value={d} className="bg-black text-white">{d}</option>
              ))}
            </select>
            
            <div className="flex flex-col gap-3 pt-4 border-t border-white/5">
              <div className="flex justify-between items-center text-[10px] font-bold text-white/50 font-mono tracking-widest uppercase">
                <span>Küresel Zaman Sensörü</span>
                <span className="text-[#00ffcc] text-xs">{currentHour.toString().padStart(2, '0')}:00</span>
              </div>
              <input
                type="range"
                min="0" max="23" step="1"
                value={currentHour}
                onChange={(e) => setCurrentHour(parseInt(e.target.value))}
                className="w-full h-1 bg-white/10 rounded-lg appearance-none cursor-pointer border border-white/5 mt-1"
                style={{ accentColor: '#00ffcc' }}
              />
            </div>
          </div>

          {/* MANYETİK SİMÜLATÖR */}
          <div className="bg-[#050510]/80 backdrop-blur-md border border-white/5 rounded-[12px] p-4 flex flex-col gap-4 shadow-xl">
             <h2 className="text-white/60 text-[10px] uppercase font-bold tracking-[0.15em] flex items-center justify-between">
                <span className="flex items-center gap-2"><Cpu className="w-3 h-3 text-white/40" /> Manyetik Simülatör (GSM)</span>
                <span className="text-[8px] border border-red-500/20 bg-red-500/10 text-red-400 px-1 py-0.5 rounded">SİMÜLE Kp ETKİSİ</span>
             </h2>

             <div className="flex justify-between items-end pb-4 border-b border-white/5">
               <div className="flex flex-col">
                 <span className="text-[8px] text-white/50 uppercase tracking-[0.2em] mb-1">Tahmini Kp İndeksi</span>
                 <span className="text-4xl font-light font-mono leading-none tracking-tight">{simulatedKp.toFixed(1)}</span>
               </div>
               <div className="flex flex-col text-right">
                 <span className="text-[8px] text-white/40 uppercase tracking-[0.2em] mb-1">Bağlantılı Fırtına Şiddeti</span>
                 <span className={`text-xs font-bold uppercase tracking-widest ${simulatedKp >= 8 ? 'text-purple-400' : simulatedKp >= 6 ? 'text-red-400' : simulatedKp >= 4 ? 'text-orange-400' : 'text-[#0a84ff]'}`}>
                    {simulatedKp >= 8.5 ? 'G5 (EKSTREM)' : simulatedKp >= 7.5 ? 'G4 (ŞİDDETLİ)' : simulatedKp >= 6.0 ? 'G3 (GÜÇLÜ)' : simulatedKp >= 4.5 ? 'G2 (ORTA)' : simulatedKp >= 3.0 ? 'G1 (MİNÖR)' : 'G0 (STABİL)'}
                 </span>
               </div>
             </div>

             <div className="flex flex-col gap-4 mt-2">
                <div className="flex flex-col gap-2">
                  <div className="flex justify-between items-center text-[10px] font-bold text-white/50 font-mono"><span>Bx</span> <span className="text-[#0a84ff]">{simBx} nT</span></div>
                  <input type="range" min="-30" max="30" step="1" value={simBx} onChange={(e) => setSimBx(parseInt(e.target.value))} className="w-full h-1 bg-white/10 rounded-lg appearance-none cursor-pointer" />
                </div>
                <div className="flex flex-col gap-2">
                  <div className="flex justify-between items-center text-[10px] font-bold text-white/50 font-mono"><span>By</span> <span className="text-[#0a84ff]">{simBy} nT</span></div>
                  <input type="range" min="-30" max="30" step="1" value={simBy} onChange={(e) => setSimBy(parseInt(e.target.value))} className="w-full h-1 bg-white/10 rounded-lg appearance-none cursor-pointer" />
                </div>
                <div className="flex flex-col gap-2">
                  <div className="flex justify-between items-center text-[9px] font-bold text-white/50 font-mono"><span>Bz</span> <span className="text-red-400">{simBz} nT</span></div>
                  <input type="range" min="-50" max="50" step="1" value={simBz} onChange={(e) => setSimBz(parseInt(e.target.value))} className="w-full h-1 bg-[#0a84ff]/20 rounded-lg appearance-none cursor-pointer" style={{accentColor: 'red'}} />
                </div>
             </div>
             
             <div className="flex flex-col gap-2 mt-2">
                <span className="text-[9px] font-bold text-white/50 uppercase tracking-widest">CME Sarmal Yönü (Helicity)</span>
                <div className="flex gap-2">
                  <button onClick={() => setSimHelicity("CW")} className={`flex-1 py-2 rounded-lg text-[9px] font-bold uppercase tracking-widest border transition-all ${simHelicity === "CW" ? "bg-purple-500/20 border-purple-500/50 text-purple-300" : "bg-transparent border-white/10 text-white/40"}`}>↻ Saat Yönü</button>
                  <button onClick={() => setSimHelicity("CCW")} className={`flex-1 py-2 rounded-lg text-[9px] font-bold uppercase tracking-widest border transition-all ${simHelicity === "CCW" ? "bg-cyan-500/20 border-cyan-500/50 text-cyan-300" : "bg-transparent border-white/10 text-white/40"}`}>↺ Ters Yön</button>
                </div>
             </div>
          </div>

          <div className="flex-1 min-h-[10px]"></div>

          {/* HARİTA YÜZEY SEÇİCİ */}
          <div className="relative w-full shrink-0">
            <button
              onClick={() => setIsLayerMenuOpen(!isLayerMenuOpen)}
              className={`w-full bg-[#050510]/80 backdrop-blur-md border border-white/5 rounded-[12px] p-4 flex items-center justify-between transition-all font-bold text-[10px] tracking-widest uppercase text-white/70 shadow-xl`}
            >
              <span className="flex items-center gap-2">
                <Flame className={`w-3 h-3 ${activeLayer !== "none" ? 'text-red-500' : 'text-white/40'}`} />
                {activeLayer === "none" ? "Harita: KAPALI" : activeLayer === "aurora" ? "Harita: Aurora Ovali" : activeLayer === "sep" ? "Harita: SEP Radyasyonu" : "Harita: GIC Elektrik Akımı"}
              </span>
              <span className="text-[8px]">{isLayerMenuOpen ? '▲' : '▼'}</span>
            </button>
            {isLayerMenuOpen && (
              <div className="absolute bottom-full left-0 w-full mb-2 bg-black/98 backdrop-blur-3xl border border-white/20 rounded-xl overflow-hidden shadow-2xl z-50 flex flex-col">
                <button onClick={() => { setActiveLayer("none"); setIsLayerMenuOpen(false); }} className="px-4 py-3 text-left text-[9px] uppercase font-bold tracking-widest text-white/50 hover:bg-white/10">Katmanı Kapat</button>
                <div className="h-[1px] w-full bg-white/10" />
                <button onClick={() => { setActiveLayer("aurora"); setIsLayerMenuOpen(false); }} className="px-4 py-3 text-left text-[9px] uppercase font-bold tracking-widest text-[#00ffcc]/70 hover:bg-[#00ffcc]/10">1. Aurora Borealis</button>
                <button onClick={() => { setActiveLayer("sep"); setIsLayerMenuOpen(false); }} className="px-4 py-3 text-left text-[9px] uppercase font-bold tracking-widest text-red-500/70 hover:bg-red-500/10">2. SEP Radyasyonu</button>
                <button onClick={() => { setActiveLayer("gic"); setIsLayerMenuOpen(false); }} className="px-4 py-3 text-left text-[9px] uppercase font-bold tracking-widest text-orange-400/70 hover:bg-orange-400/10">3. GIC Elektrik Akımı</button>
              </div>
            )}
          </div>
        </div>

        {/* --- ORTA ÜST MODÜL KALDIRILDI: SAĞA TAŞINDI --- */}

        {/* --- MOBİL İÇİN BOŞLUK (DÜNYA'YI GÖRMEK VE ÇEVİRMEK İÇİN) --- */}
        <div className="w-full h-[35vh] md:hidden pointer-events-none shrink-0" />

        {/* --- SAĞ TARAFI: Veri Dashboard (HUD) --- */}
        <div className="pointer-events-auto flex flex-col gap-4 w-full md:w-[260px] lg:w-[280px] xl:w-[320px] h-auto md:max-h-full overflow-visible md:overflow-y-auto custom-scrollbar pl-0 md:pl-2 shrink-0 pb-12 md:pb-6">
          
          {/* BÖLGESEL ETKİ ANALİZİ (YENİ KARE TASARIM) */}
          <div className="bg-[#050510]/80 backdrop-blur-md border border-white/5 rounded-[12px] p-4 flex flex-col gap-3 shadow-xl pointer-events-auto">
            <h2 className="text-white/60 text-[10px] uppercase font-bold tracking-widest flex items-center gap-2 mb-1">
              <ShieldCheck className="w-3 h-3 text-cyan-400" /> Bölgesel Etki Analizi
            </h2>
            <div className={`flex flex-col items-center justify-center p-3 h-[70px] border ${regionalRiskData ? regionalRiskData.borderColor : 'border-white/5'} ${regionalRiskData?.bgColor || 'bg-black/20'} rounded-xl transition-all`}>
              {activeLayer === "none" ? (
                <span className="text-[10px] text-white/30 uppercase tracking-[0.1em] text-center leading-snug">Analiz İçin Katman Seçin</span>
              ) : regionalRiskData?.level === "Normal" ? (
                 <span className="text-[11px] text-green-400 font-bold uppercase tracking-[0.1em] text-center leading-snug">Sistematik Tehdit Yok</span>
              ) : (
                 <span className={`text-[11px] font-bold uppercase tracking-[0.1em] text-center leading-snug ${regionalRiskData?.color}`}>{regionalRiskData?.level}</span>
              )}
            </div>
          </div>

          {/* CANLI PATLAMA (CME) RİSKİ */}
          <div className="bg-[#050510]/80 backdrop-blur-md border border-white/5 rounded-[12px] p-4 flex flex-col gap-3 shadow-xl">
            <h2 className="text-white/60 text-[10px] uppercase font-bold tracking-[0.15em] flex items-center gap-2 mb-1">
              <Activity className="w-3 h-3 text-white/40" /> Canlı Patlama (CME) Riski
            </h2>
            <div className="flex items-end justify-between">
              <span className={`text-6xl font-light font-mono leading-none tracking-tight ${(cmePrediction?.probability ?? 0) >= 50 ? 'text-red-400' : 'text-white'}`}>%{(cmePrediction?.probability ?? 0).toString().padStart(2, '0')}</span>
              <div className="flex flex-col text-right mb-1 border-l border-white/10 pl-3">
                 <span className="text-[8px] text-white/40 font-bold tracking-[0.2em] uppercase mb-1">Trend</span>
                 <span className="text-[10px] text-white font-mono tracking-widest uppercase">{cmePrediction?.trendStr || 'HIZLI'}</span>
              </div>
            </div>
          </div>

          {/* GÜNEŞ LEKE DURUMU */}
          <div className="bg-[#050510]/80 backdrop-blur-md border border-white/5 rounded-[12px] p-4 flex flex-col gap-3 shadow-xl">
            <h2 className="text-white/60 text-[10px] uppercase font-bold tracking-[0.15em] flex items-center gap-2 mb-1">
              <Sun className="w-3 h-3 text-white/40" /> Güneş Leke Durumu
            </h2>
            <div className="flex items-center justify-between">
              <div className="flex items-end gap-2">
                <span className="text-5xl font-light font-mono text-white leading-none tracking-tight">{solarSummary?.totalSpots ?? 0}</span>
                <span className="text-[14px] text-white/50 tracking-widest font-mono mb-1 uppercase">Leke</span>
              </div>
              <div className="flex flex-col border-l border-white/10 pl-3">
                 <span className="text-[8px] text-white/40 font-bold tracking-widest uppercase mb-1 text-right">M. Sınıfı</span>
                 <span className="text-[10px] text-orange-300 font-mono tracking-widest uppercase text-right leading-none">{solarSummary?.highestMagClass || '?'}</span>
              </div>
            </div>
          </div>

          {/* SENTETİK RİSK İNDEKSİ (SSRI) */}
          <div className="bg-[#050510]/80 backdrop-blur-md border border-white/5 rounded-[12px] p-4 flex flex-col gap-3 shadow-xl">
            <h2 className="text-white/60 text-[10px] uppercase font-bold tracking-[0.15em] flex items-center gap-2 mb-1">
              <AlertTriangle className="w-3 h-3 text-white/40" /> Sentetik Risk İndeksi (SSRI)
            </h2>
            <div className="flex items-end justify-between">
                <span className={`text-6xl font-light font-mono leading-none tracking-tight ${solarSummary?.riskColor || 'text-white'}`}>{solarSummary?.threatScore ?? 0}</span>
                <span className={`text-[12px] tracking-widest font-mono font-bold uppercase mb-1 ${solarSummary?.riskColor || 'text-white/50'} border-b border-current pb-1`}>
                  {solarSummary?.riskLevel?.split(' ')[0] || 'HESAPLANIYOR'}
                </span>
            </div>
          </div>

          {/* JEOMANYETİK AKTİVİTE */}
          <div className="bg-[#050510]/80 backdrop-blur-md border border-white/5 rounded-[12px] p-4 flex flex-col gap-3 shadow-xl">
            <h2 className="text-white/60 text-[10px] uppercase font-bold tracking-[0.15em] flex items-center gap-2 mb-1">
              <Cpu className="w-3 h-3 text-white/40" /> Jeomanyetik Aktivite (Kp)
            </h2>
            <div className="flex items-center justify-between">
              <div className="flex items-end gap-2">
                <span className={`text-5xl font-light font-mono leading-none tracking-tight ${systemSafety === 'Critical' ? 'text-red-500' : systemSafety === 'Warning' ? 'text-orange-400' : 'text-green-400'}`}>{currentKp?.toFixed(1) || '0.0'}</span>
              </div>
              <span className="text-[14px] text-green-400/70 font-bold tracking-widest font-mono mb-1 uppercase border border-green-500/20 bg-green-500/10 px-2 py-1 rounded">
                SAFE
              </span>
            </div>
          </div>

          {/* ÖNLEM VE AKSİYON PLANI (ÖN İZLEME) */}
          {regionalRiskData && regionalRiskData.level !== "Normal" && activeLayer !== "none" && (
            <div className="bg-[#050510]/80 backdrop-blur-md border border-red-500/30 rounded-[12px] p-4 flex flex-col gap-3 shadow-[0_0_15px_rgba(239,68,68,0.1)] pointer-events-auto">
               <div className="flex items-center justify-between border-b border-red-500/20 pb-2">
                 <h2 className="text-red-400 text-[10px] uppercase font-bold tracking-[0.15em] flex items-center gap-2">
                    <ShieldCheck className="w-3 h-3 animate-pulse" /> ÖNLEM & AKSİYON
                 </h2>
                 <button onClick={() => setIsActionPlanOpen(true)} className="text-white/40 text-[8px] border border-white/10 px-2 py-1 rounded uppercase tracking-widest hover:bg-white/10 hover:text-white transition-colors cursor-pointer">
                   AÇ
                 </button>
               </div>
               
               <div className="flex flex-col gap-3 relative z-10 max-h-[200px] overflow-y-auto custom-scrollbar pr-2 mt-1">
                 {/* Önizleme - Etkiler */}
                 {regionalRiskData.threats && regionalRiskData.threats.length > 0 && (
                   <ul className="flex flex-col gap-2 opacity-80">
                     {regionalRiskData.threats.map((t, i) => (
                       <li key={`preview-t-${i}`} className="flex items-start gap-2 text-[10px] text-white/60 font-mono tracking-wide leading-relaxed">
                         <span className="text-red-500/60 mt-0.5">•</span>
                         <span dangerouslySetInnerHTML={{__html: t}} />
                       </li>
                     ))}
                   </ul>
                 )}

                 {/* Önizleme - Aksiyonlar */}
                 {regionalRiskData.actions && regionalRiskData.actions.length > 0 && (
                   <div className="border-t border-white/5 pt-2 opacity-80">
                     <span className="text-[8px] font-bold text-[#0a84ff] uppercase tracking-widest mb-1.5 block">Önerilen Acil Eylem</span>
                     <ul className="flex flex-col gap-2">
                       {regionalRiskData.actions.map((a, i) => (
                         <li key={`preview-a-${i}`} className="flex items-start gap-2 text-[10px] text-white/80 font-mono tracking-wide leading-relaxed">
                           <span className="text-[#0a84ff]/80 mt-0.5">■</span>
                           <span dangerouslySetInnerHTML={{__html: a}} />
                         </li>
                       ))}
                     </ul>
                   </div>
                 )}
               </div>
            </div>
          )}

        </div>
      </div>

      {/* --- GENİŞLETİLMİŞ AKSİYON PLANI MODALI --- */}
      {isActionPlanOpen && regionalRiskData && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-md p-4 animate-in fade-in duration-300 pointer-events-auto">
          <div className="bg-[#050510]/95 border border-red-500/30 rounded-[16px] p-6 lg:p-8 max-w-3xl w-full shadow-[0_0_50px_rgba(239,68,68,0.15)] flex flex-col gap-6 relative">
            <button onClick={() => setIsActionPlanOpen(false)} className="absolute top-4 right-4 text-white/40 hover:text-white transition-colors p-2">
               <span className="text-xs uppercase tracking-widest font-bold">Kapat [X]</span>
            </button>

            <div className="border-b border-red-500/20 pb-4">
              <h2 className="text-red-500 text-lg lg:text-xl uppercase font-light tracking-[0.2em] flex items-center gap-3">
                <ShieldCheck className="w-5 h-5 lg:w-6 lg:h-6 animate-pulse" /> Acil Durum & Altyapı Koruma Planı
              </h2>
              <p className="text-red-400/60 text-[10px] lg:text-xs tracking-[0.2em] uppercase mt-2 font-bold">{regionalRiskData.level}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-8 overflow-y-auto max-h-[60vh] custom-scrollbar pr-2">
              {/* Etkiler */}
              <div className="flex flex-col gap-4">
                <h3 className="text-white/50 text-[10px] lg:text-xs uppercase tracking-[0.2em] font-bold border-l-2 border-red-500/50 pl-3">Olası Altyapı Etkileri</h3>
                <ul className="flex flex-col gap-3">
                  {regionalRiskData.threats.map((t, i) => (
                    <li key={`t-${i}`} className="text-[10px] lg:text-xs text-white/70 font-mono leading-relaxed bg-white/5 p-3 lg:p-4 rounded-xl border border-white/5 flex items-start gap-3">
                      <span className="text-red-500/60 mt-0.5">•</span>
                      <span dangerouslySetInnerHTML={{__html: t}} />
                    </li>
                  ))}
                </ul>
              </div>
              
              {/* Aksiyonlar */}
              <div className="flex flex-col gap-4">
                <h3 className="text-[#0a84ff]/70 text-[10px] lg:text-xs uppercase tracking-[0.2em] font-bold border-l-2 border-[#0a84ff]/50 pl-3">Önerilen Sistem Protokolü</h3>
                <ul className="flex flex-col gap-3">
                  {regionalRiskData.actions.map((a, i) => (
                    <li key={`a-${i}`} className="text-[10px] lg:text-xs text-[#0a84ff]/90 font-mono leading-relaxed bg-[#0a84ff]/5 p-3 lg:p-4 rounded-xl border border-[#0a84ff]/10 relative overflow-hidden group">
                      <div className="absolute left-0 top-0 bottom-0 w-1 bg-[#0a84ff]/20 group-hover:bg-[#0a84ff]/50 transition-colors" />
                      <div className="pl-3" dangerouslySetInnerHTML={{__html: a}} />
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            
            <div className="mt-2 pt-4 border-t border-white/5 flex justify-end gap-3">
               <button onClick={() => setIsActionPlanOpen(false)} className="px-6 py-2.5 bg-red-500/10 text-red-500 text-[10px] uppercase tracking-widest font-bold rounded-[8px] border border-red-500/30 hover:bg-red-500 hover:text-white transition-all">Geri Dön</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
