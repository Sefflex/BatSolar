"use client";

import { useState, useEffect, useMemo } from "react";
import dynamic from "next/dynamic";
import axios from "axios";
import { format, subDays } from "date-fns";
import {
  Search, Navigation, Activity, Sun, AlertTriangle, ShieldCheck, Info, Flame, Cpu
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
    <div className="relative w-screen h-screen overflow-hidden font-sans antialiased text-white selection:bg-green-500/30">

      {}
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

      {}
      <div className="absolute inset-0 pointer-events-none z-10 flex flex-col md:flex-row justify-between p-4 md:p-8 gap-6 h-full">

        {}
        <div className="pointer-events-auto flex flex-col gap-6 w-full md:w-[380px] h-max max-h-full">

          {}
          <div className="bg-black/30 backdrop-blur-2xl border border-white/10 p-5 rounded-3xl shadow-2xl flex flex-col gap-4 group hover:bg-black/40 transition-all duration-500">
            <h2 className="text-white/50 text-[10px] uppercase font-bold tracking-widest flex items-center gap-2">
              <Navigation className="w-3 h-3" /> Yörünge Hedefleme Kiti
            </h2>

            <div className="relative z-50">
              <form onSubmit={handleSearch} className="relative flex items-center">
                <Search className="absolute left-4 w-4 h-4 text-white/50" />
                <input
                  type="text"
                  placeholder="Gezegen yüzeyinde arama yap..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-2xl py-3 pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all font-light placeholder:text-white/30 text-white"
                />
                <button type="submit" disabled={geoLoading || isSearching} className="absolute right-2 px-3 py-1 bg-white/10 hover:bg-white/20 rounded-xl text-xs font-medium backdrop-blur-md transition-all flex items-center justify-center">
                  {(geoLoading || isSearching) ? <div className="w-3 h-3 border-2 border-white/50 border-t-white rounded-full animate-spin" /> : "Bul"}
                </button>
              </form>

              {}
              {suggestions.length > 0 && (
                <div className="absolute top-full left-0 mt-2 w-full bg-black/90 backdrop-blur-3xl shadow-[0_10px_40px_rgba(0,0,0,0.8)] border border-white/10 rounded-2xl overflow-hidden flex flex-col max-h-[250px] overflow-y-auto custom-scrollbar">
                  {suggestions.map((s, idx) => (
                    <div
                      key={idx}
                      onClick={() => selectLocation(s)}
                      className="px-4 py-3 cursor-pointer transition-all border-b border-white/5 last:border-0 hover:bg-[#0a84ff]/20 flex flex-col group"
                    >
                      <span className="text-[11px] font-bold text-white group-hover:text-[#0a84ff] transition-colors">{s.display_name.split(',')[0]}</span>
                      <span className="text-[9px] text-white/40 uppercase mt-0.5 max-w-full truncate">{s.display_name}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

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

          {}
          <div className={`bg-black/30 backdrop-blur-2xl border ${regionalRiskData ? regionalRiskData.borderColor : 'border-white/10'} p-5 rounded-3xl shadow-2xl flex flex-col gap-3 transition-colors duration-500`}>
            <h2 className="text-white/50 text-[10px] uppercase font-bold tracking-widest flex items-center justify-between">
              <span className="flex items-center gap-2"><ShieldCheck className="w-3 h-3" /> Bölgesel Etki Analizi</span>
              {regionalRiskData && (
                <span className={`px-2 py-0.5 rounded-full text-[8px] border font-bold ${regionalRiskData.borderColor} ${regionalRiskData.bgColor} ${regionalRiskData.color}`}>
                  RİSK: {regionalRiskData.level}
                </span>
              )}
            </h2>

            {activeLayer === "none" ? (
              <p className="text-[10px] text-white/30 uppercase tracking-widest leading-relaxed mt-2 text-center">
                Analizi Görmek İçin Harita Katmanı Seçiniz
              </p>
            ) : regionalRiskData?.level === "Normal" ? (
              <p className="text-[10px] text-green-400/70 uppercase tracking-widest leading-relaxed mt-2 text-center flex flex-col items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-green-500/50" />
                Sistematik Tehdit Yok.<br />
                <span className="text-[8px] text-white/30">(Hedef lokasyon, risk bandının dışında veya güvenli enlemde)</span>
              </p>
            ) : (
              <div className="flex flex-col gap-4 mt-2 max-h-[220px] overflow-y-auto custom-scrollbar pr-2 mr-[-4px]">
                
                {regionalRiskData?.threats && regionalRiskData.threats.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <p className="text-[10px] text-red-400/80 uppercase font-bold tracking-widest flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" /> Olası Altyapı Etkileri
                    </p>
                    <ul className="flex flex-col gap-2 bg-red-500/5 rounded-xl p-3 border border-red-500/10">
                      {regionalRiskData.threats.map((t, i) => (
                        <li key={`threat-${i}`} className="flex gap-2 text-xs text-white/70 leading-relaxed font-light">
                          <span className="text-red-500/50 mt-0.5">•</span>
                          {t}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {regionalRiskData?.actions && regionalRiskData.actions.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <p className="text-[10px] text-[#0a84ff]/80 uppercase font-bold tracking-widest flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" /> Önerilen Aksiyon Planı
                    </p>
                    <ul className="flex flex-col gap-2 bg-[#0a84ff]/5 rounded-xl p-3 border border-[#0a84ff]/10">
                      {regionalRiskData.actions.map((a, i) => (
                        <li key={`action-${i}`} className="flex gap-2 text-xs text-white/70 leading-relaxed font-light">
                          <span className="text-[#0a84ff]/50 mt-0.5">▪</span>
                          {a}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>

          {}
          <div className="bg-black/30 backdrop-blur-2xl border border-white/10 p-5 rounded-3xl shadow-2xl flex flex-col gap-4 group hover:bg-black/40 transition-all duration-500 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-32 h-32 bg-purple-600/10 blur-3xl rounded-full z-0 pointer-events-none" />

            <div className="relative z-10 flex justify-between items-start">
              <div className="flex flex-col gap-1">
                <h2 className="text-white/50 text-[10px] uppercase font-bold tracking-widest flex items-center gap-2">
                  <Cpu className="w-3 h-3 text-purple-400" /> Manyetik Simülatör (GSM)
                </h2>
              </div>
              <span className={`text-[9px] font-mono px-2 py-0.5 rounded border uppercase tracking-wider ${simulatedKp >= 7 ? 'bg-red-500/20 text-red-500 border-red-500/30' : simulatedKp >= 5 ? 'bg-orange-500/20 text-orange-400 border-orange-500/30' : 'bg-[#0a84ff]/20 text-[#0a84ff] border-[#0a84ff]/30'}`}>
                SİMÜLE Kp Etkisi
              </span>
            </div>

            <div className="relative z-10 flex items-end gap-3 border-b border-white/5 pb-4 mt-1">
              <div className="flex flex-col">
                <span className="text-[10px] text-white/50 uppercase font-mono tracking-widest">Tahmini Kp İndeksi</span>
                <span className="text-5xl font-light tracking-tight font-mono text-white">{simulatedKp.toFixed(1)}</span>
              </div>
              <div className="flex flex-col pb-1 ml-auto text-right">
                <span className="text-[9px] text-white/40 uppercase font-bold">Tahmini Fırtına Şiddeti</span>
                <span className={`text-sm font-bold tracking-wider uppercase ${simulatedKp >= 8 ? 'text-purple-400' : simulatedKp >= 6 ? 'text-red-400' : simulatedKp >= 4 ? 'text-orange-400' : 'text-[#0a84ff]'}`}>
                  {simulatedKp >= 8.5 ? 'G5 (Ekstrem Fırtına)' :
                    simulatedKp >= 7.5 ? 'G4 (Şiddetli Fırtına)' :
                      simulatedKp >= 6.0 ? 'G3 (Güçlü Fırtına)' :
                        simulatedKp >= 4.5 ? 'G2 (Orta Fırtına)' :
                          simulatedKp >= 3.0 ? 'G1 (Minör Fırtına)' : 'G0 (Stabil Rüzgar)'}
                </span>
              </div>
            </div>

            <div className="relative z-10 flex flex-col gap-5 mt-2">
              {}
              <div className="flex flex-col gap-4">
                {}
                <div className="flex flex-col gap-2">
                  <div className="flex justify-between items-center text-[9px] font-bold text-white/50 mb-1">
                    <span>B<sub className="-ml-0.5">x</sub></span> <span>{simBx} nT</span>
                  </div>
                  <input type="range" min="-30" max="30" step="1" value={simBx} onChange={(e) => setSimBx(parseInt(e.target.value))} className="w-full h-1 bg-white/10 rounded-lg appearance-none cursor-pointer" />
                </div>

                {}
                <div className="flex flex-col gap-2">
                  <div className="flex justify-between items-center text-[9px] font-bold text-white/50 mb-1">
                    <span>B<sub className="-ml-0.5">y</sub></span> <span>{simBy} nT</span>
                  </div>
                  <input type="range" min="-30" max="30" step="1" value={simBy} onChange={(e) => setSimBy(parseInt(e.target.value))} className="w-full h-1 bg-white/10 rounded-lg appearance-none cursor-pointer" />
                </div>

                {}
                <div className="flex flex-col gap-2 mt-2">
                  <div className="flex justify-between items-center text-[9px] font-bold text-white/50 mb-1">
                    <span>B<sub className="text-[8px] -ml-1">z</sub></span>
                    <span>{simBz} nT</span>
                  </div>
                  <input type="range" min="-50" max="50" step="1" value={simBz} onChange={(e) => setSimBz(parseInt(e.target.value))} className="w-full h-1 bg-white/10 shadow-[0_0_10px_rgba(255,255,255,0.1)] rounded-lg appearance-none cursor-pointer" />
                </div>
              </div>

              {}
              <div className="flex flex-col gap-2 mt-2">
                <span className="text-[9px] font-bold text-white/50 uppercase tracking-widest">CME Sarmal Yönü (Helicity)</span>
                <div className="flex gap-2">
                  <button
                    onClick={() => setSimHelicity("CW")}
                    className={`flex-1 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest border transition-all duration-300 ${simHelicity === "CW"
                      ? "bg-purple-500/20 border-purple-500/50 text-purple-300 shadow-[0_0_15px_rgba(168,85,247,0.3)]"
                      : "bg-white/5 border-white/10 text-white/40 hover:bg-white/10"
                      }`}
                  >
                    ↻ Saat Yönü
                  </button>
                  <button
                    onClick={() => setSimHelicity("CCW")}
                    className={`flex-1 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest border transition-all duration-300 ${simHelicity === "CCW"
                      ? "bg-cyan-500/20 border-cyan-500/50 text-cyan-300 shadow-[0_0_15px_rgba(6,182,212,0.3)]"
                      : "bg-white/5 border-white/10 text-white/40 hover:bg-white/10"
                      }`}
                  >
                    ↺ Ters Yön
                  </button>
                </div>
              </div>

            </div>
          </div>

          {}
          <div className="relative w-full">
            <button
              onClick={() => setIsLayerMenuOpen(!isLayerMenuOpen)}
              className={`w-full backdrop-blur-2xl border p-4 rounded-2xl flex items-center justify-between transition-all duration-300 font-medium ${activeLayer !== "none"
                ? 'bg-[#0a84ff]/20 border-[#0a84ff]/50 shadow-[0_0_20px_rgba(10,132,255,0.3)] text-white'
                : 'bg-black/30 border-white/10 text-white/70 hover:bg-black/50 hover:text-white'
                }`}
            >
              <span className="flex items-center gap-3">
                <Flame className={`w-5 h-5 ${activeLayer !== "none" ? 'text-red-500 animate-pulse' : 'text-white/40'}`} />
                {activeLayer === "none" ? "Küresel Etki Haritaları" :
                  activeLayer === "aurora" ? "Harita: Aurora Ovali" :
                    activeLayer === "sep" ? "Harita: SEP Radyasyonu" :
                      "Harita: GIC Elektrik Ağı"}
              </span>
              <div className="text-white/50 text-xs">
                {isLayerMenuOpen ? '▲' : '▼'}
              </div>
            </button>

            {}
            {isLayerMenuOpen && (
              <div className="absolute bottom-full left-0 w-full mb-2 bg-black/95 backdrop-blur-3xl border border-white/10 rounded-2xl overflow-hidden shadow-[0_-10px_40px_rgba(0,0,0,0.5)] z-50 flex flex-col">
                <button onClick={() => { setActiveLayer("none"); setIsLayerMenuOpen(false); }} className={`px-5 py-4 text-left text-[11px] uppercase font-bold tracking-widest transition-all ${activeLayer === "none" ? "bg-white/10 text-white" : "text-white/50 hover:bg-white/5 hover:text-white"}`}>
                  Katmanı Kapat
                </button>
                <div className="h-[1px] w-full bg-gradient-to-r from-transparent via-white/10 to-transparent" />
                <button onClick={() => { setActiveLayer("aurora"); setIsLayerMenuOpen(false); }} className={`px-5 py-4 text-left text-[11px] uppercase font-bold tracking-widest transition-all flex flex-col gap-1 group ${activeLayer === "aurora" ? "bg-[#00ffcc]/10 text-[#00ffcc]" : "text-white/60 hover:bg-[#00ffcc]/5 hover:text-[#00ffcc]/80"}`}>
                  1. Aurora Borealis
                  <span className="text-[8px] opacity-60 text-white group-hover:opacity-100 transition-opacity">Kutup Halkası Şiddet Haritası</span>
                </button>
                <button onClick={() => { setActiveLayer("sep"); setIsLayerMenuOpen(false); }} className={`px-5 py-4 text-left text-[11px] uppercase font-bold tracking-widest transition-all flex flex-col gap-1 group ${activeLayer === "sep" ? "bg-red-500/10 text-red-500" : "text-white/60 hover:bg-red-500/5 hover:text-red-500/80"}`}>
                  2. SEP Radyasyonu
                  <span className="text-[8px] opacity-60 text-white group-hover:opacity-100 transition-opacity">Uzay İstasyonu & Atmosferik İyonize Alan</span>
                </button>
                <button onClick={() => { setActiveLayer("gic"); setIsLayerMenuOpen(false); }} className={`px-5 py-4 text-left text-[11px] uppercase font-bold tracking-widest transition-all flex flex-col gap-1 group ${activeLayer === "gic" ? "bg-orange-500/10 text-orange-500" : "text-white/60 hover:bg-orange-500/5 hover:text-orange-500/80"}`}>
                  3. GIC Elektrik Akımı
                  <span className="text-[8px] opacity-60 text-white group-hover:opacity-100 transition-opacity">Kıtalar Arası Enerji Şebekesi Risk Alanı</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {}
        <div className="pointer-events-auto flex flex-col gap-4 w-full md:w-[380px] max-h-full overflow-y-auto custom-scrollbar">

          {}
          <div className="flex-shrink-0 bg-black/40 backdrop-blur-3xl border border-[#0a84ff]/30 p-5 rounded-3xl shadow-[0_0_20px_rgba(10,132,255,0.15)] relative overflow-hidden group">
            <div className="absolute top-[-30px] right-[-30px] w-[100px] h-[100px] bg-[#0a84ff]/20 blur-3xl rounded-full z-0 pointer-events-none" />
            <h2 className="text-[#0a84ff]/80 text-[10px] uppercase font-bold tracking-widest flex items-center gap-2 relative z-10 mb-2">
              <Activity className="w-3 h-3 text-[#0a84ff]" /> Canlı Patlama (CME) Riski
            </h2>
            <div className="relative z-10 flex flex-col gap-1 mt-2 border-t border-[#0a84ff]/10 pt-3">
              <span className="text-white/50 text-[10px] uppercase font-bold block flex items-center gap-2">
                Tüm Zamanlar Evrimi ({cmePrediction?.totalDays ?? '?'} Gün)
              </span>
              <div className="flex items-end gap-3 mt-1">
                <span className={`text-4xl font-light tracking-widest font-mono ${(cmePrediction?.probability ?? 0) >= 50 ? 'text-red-400' : 'text-[#0a84ff]'}`}>
                  %{cmePrediction?.probability ?? '?'}
                </span>
                <div className="flex flex-col border-l border-white/10 pl-3 pb-1 gap-1">
                  <span className="text-[10px] text-white/50 font-mono tracking-widest uppercase mb-1">
                    Trend: {cmePrediction?.trendStr || 'Hesaplanıyor...'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {}
          <div className="flex-shrink-0 bg-black/30 backdrop-blur-2xl border border-white/10 p-5 rounded-3xl shadow-2xl relative overflow-hidden group hover:bg-black/40 transition-all duration-500">
            <h2 className="text-white/50 text-[10px] uppercase font-bold tracking-widest flex items-center gap-2 mb-4 border-b border-white/10 pb-3">
              <Activity className="w-3 h-3 text-purple-400" /> Tarih Seçici — NOAA SRS Arşivi
            </h2>
            <select
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-2xl py-3 px-4 text-sm text-white font-mono focus:outline-none focus:ring-2 focus:ring-purple-500/50 transition-all cursor-pointer [color-scheme:dark] appearance-none"
            >
              {availableDates.map((d) => (
                <option key={d} value={d} className="bg-black text-white">{d}</option>
              ))}
            </select>
            <span className="text-[9px] text-white/30 font-mono mt-2 block">
              API'de {availableDates.length} gün mevcut ({availableDates[availableDates.length - 1] || '...'} → {availableDates[0] || '...'})
            </span>
          </div>

          {}
          <div className="flex-shrink-0 bg-black/30 backdrop-blur-2xl border border-white/10 p-5 rounded-3xl shadow-2xl relative overflow-hidden group hover:bg-black/40 transition-all duration-500">
            <h2 className="text-[#0a84ff]/80 text-[10px] uppercase font-bold tracking-widest flex items-center gap-2 mb-4 border-b border-white/10 pb-3">
              <Sun className="w-3 h-3 text-[#0a84ff]" /> Küresel Zaman Sensörü (UTC)
            </h2>
            <div className="flex flex-col gap-3 mt-1">
              <div className="flex justify-between items-center px-1">
                <span className="text-[10px] text-white/40 font-mono">00:00</span>
                <span className="text-3xl font-light tracking-widest font-mono text-white">
                  {currentHour.toString().padStart(2, '0')}<span className="text-xl text-white/40">:00</span>
                </span>
                <span className="text-[10px] text-white/40 font-mono">23:00</span>
              </div>

              <input
                type="range"
                min="0" max="23" step="1"
                value={currentHour}
                onChange={(e) => setCurrentHour(parseInt(e.target.value))}
                className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer border border-white/5"
                style={{ accentColor: '#0a84ff' }}
              />
              <span className="text-[9px] text-center text-white/30 font-mono mt-1 w-full block uppercase tracking-widest leading-relaxed">
                Radyasyon Asimetrisi ve Işık-Gölge çizgisini etkiler
              </span>
            </div>
          </div>

          {}
          <div className="flex-shrink-0 bg-black/30 backdrop-blur-2xl border border-white/10 p-5 rounded-3xl shadow-2xl relative overflow-hidden group hover:bg-black/40 transition-all duration-500">
            <div className="absolute top-[-50px] right-[-50px] w-[150px] h-[150px] bg-orange-600/20 blur-3xl rounded-full z-0 pointer-events-none" />

            <h2 className="text-white/50 text-[10px] uppercase font-bold tracking-widest flex items-center gap-2 relative z-10 mb-6 border-b border-white/10 pb-3">
              <Sun className="w-3 h-3 text-orange-400" /> Merkezi Yıldız Sensörleri — {srsDate}
            </h2>

            <div className="relative z-10 flex flex-col gap-6">

              {}
              <div className="bg-white/5 rounded-2xl p-4 border border-white/5">
                <span className="text-white/40 text-[10px] uppercase font-bold block mb-1">
                  Güneş Leke Durumu (NN Toplamı)
                </span>
                <div className="flex items-center gap-3">
                  <div className="flex -space-x-2">
                    <div className="w-8 h-8 rounded-full bg-orange-900/50 border border-orange-500/30 flex items-center justify-center shadow-[0_0_10px_rgba(249,115,22,0.5)]" />
                    <div className="w-8 h-8 rounded-full bg-orange-800/30 border border-orange-500/10 flex items-center justify-center backdrop-blur-sm" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-xl font-light text-white tracking-widest">{solarSummary?.totalSpots ?? 0} <span className="text-sm text-white/50">Leke</span></span>
                    <span className="text-[10px] text-white/40 uppercase font-mono tracking-widest">
                      Alan: {solarSummary?.totalArea ?? 0} µH · {solarSummary?.regionCount ?? 0} Bölge
                    </span>
                  </div>
                </div>
              </div>

              {}
              <div className="flex flex-col gap-1">
                <span className="text-white/40 text-[10px] uppercase font-bold block">Sentetik Risk İndeksi (SSRI)</span>
                <div className="flex items-end gap-2">
                  <p className={`text-4xl font-light tracking-tight ${solarSummary?.riskColor || 'text-white'}`}>{solarSummary?.threatScore ?? 0}</p>
                  <span className="text-[10px] font-mono text-white/50 uppercase tracking-widest mb-2">{solarSummary?.riskLevel || 'Hesap.'}</span>
                </div>
                <span className="text-[10px] font-mono text-orange-300/60 mt-1 uppercase tracking-widest leading-relaxed">
                  Max Manyetik Sınıf: <strong className="text-orange-400">{solarSummary?.highestMagClass || '?'}</strong>
                </span>
              </div>

              <div className="h-[1px] w-full bg-gradient-to-r from-white/20 to-transparent" />

              {}
              <div className="flex flex-col gap-1">
                <span className="text-white/40 text-[10px] uppercase font-bold block">Jeomanyetik Aktivite (Kp)</span>
                <div className="flex items-end gap-2">
                  <p className={`text-4xl font-light tracking-tight ${systemSafety === 'Critical' ? 'text-red-500' : systemSafety === 'Warning' ? 'text-orange-400' : 'text-[#0a84ff]'}`}>
                    {currentKp?.toFixed(1) || '0.0'}
                  </p>
                  <span className="text-[10px] font-mono text-white/50 uppercase tracking-widest mb-2">
                    {currentKp === 0 ? 'Veri Yok' : systemSafety}
                  </span>
                </div>
                <span className="text-[10px] font-mono text-[#0a84ff]/60 mt-1 uppercase tracking-widest leading-relaxed">
                  API Durumu: {currentKp === 0 ? 'Geçmiş Kp Arşiv Dışında' : 'Senkronize'}
                </span>
              </div>

            </div>
          </div>

        </div>

      </div>

    </div>
  );
}
