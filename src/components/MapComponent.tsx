"use client";

import { useEffect, useState } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// Fix Leaflet's default icon issue with Next.js
const customIcon = new L.Icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

// Calculate risk based on latitude and Kp index
const calculateRegionalRisk = (lat: number, kpIndex: number) => {
  const absLat = Math.abs(lat);
  let riskLevel = "low";
  let message = "Risk Düşük: Sistemler Normal";
  let color = "text-green-400";

  if (kpIndex >= 9) {
    if (absLat < 40) {
      riskLevel = "high";
      message = "Kritik Uyarı (Enlem < 40°): Aşırı Güneş Fırtınası. İletişim, elektrik şebekesi ve GPS sistemlerinde kopmalar yaşanabilir.";
      color = "text-red-500 font-bold";
    } else {
      riskLevel = "critical";
      message = "ÇEVRESEL ÇÖKÜŞ (Enlem > 40°): Tam sistem kararması ihtimali. Uydular ve transformatörler risk altında.";
      color = "text-purple-500 font-bold animate-pulse";
    }
  } else if (kpIndex >= 7) {
    if (absLat >= 40) {
      riskLevel = "high";
      message = "Yüksek Risk (Orta-Yüksek Enlem): Elektrik dalgalanmaları ve radyo kesintileri. Aurora görülebilir.";
      color = "text-orange-500 font-bold";
    } else {
      riskLevel = "medium";
      message = "Orta Risk (Düşük Enlem): Sinyal dalgalanmaları mümkün ancak genel sistem stabil.";
      color = "text-yellow-400";
    }
  } else if (kpIndex >= 5) {
    if (absLat >= 60) {
      riskLevel = "medium";
      message = "Dikkat (Yüksek Enlem): G5 fırtına başlangıcı. GPS hataları ve kutup ışıkları görülebilir.";
      color = "text-yellow-400";
    } else {
      riskLevel = "low";
      message = "Risk Düşük: Normal Uzay Havası Şartları.";
      color = "text-green-400";
    }
  } else {
    riskLevel = "low";
    message = "Risk Düşük: Herhangi Bir Manyetik Fırtına Tehlikesi Bulunmuyor.";
    color = "text-green-400";
  }

  return { riskLevel, message, color };
};

// Component to handle map clicks
function LocationMarker({ currentKp, onLocationSelect }: { currentKp: number; onLocationSelect: (lat: number, lng: number) => void }) {
  const [position, setPosition] = useState<L.LatLng | null>(L.latLng(37.0662, 37.3833)); // Default Gaziantep

  useMapEvents({
    click(e) {
      setPosition(e.latlng);
      onLocationSelect(e.latlng.lat, e.latlng.lng);
    },
  });

  const risk = position ? calculateRegionalRisk(position.lat, currentKp) : null;

  return position === null ? null : (
    <Marker position={position} icon={customIcon}>
      <Popup className="glass-popup">
        <div className="flex flex-col gap-2 p-1">
          <strong className="text-lg neon-text-blue border-b border-gray-600 pb-1 mb-1">
            Bölge Analizi
          </strong>
          <span className="text-xs text-gray-400">
            Enlem: {position.lat.toFixed(4)}°, Boylam: {position.lng.toFixed(4)}°
          </span>
          <span className="text-xs text-gray-400">Güncel Kp İndeksi: {currentKp}</span>
          <div className={`mt-2 text-sm ${risk?.color}`}>{risk?.message}</div>
        </div>
      </Popup>
    </Marker>
  );
}

export default function MapComponent({ currentKp }: { currentKp: number }) {
  const defaultPosition: [number, number] = [37.0662, 37.3833]; // Gaziantep Center

  // Workaround for hydration errors with Leaflet
  const [isMounted, setIsMounted] = useState(false);
  
  useEffect(() => {
    setIsMounted(true);
  }, []);

  if (!isMounted) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-transparent border-2 border-dashed border-[rgba(0,210,255,0.3)] rounded-xl">
        <p className="neon-text-blue animate-pulse-slow">Harita Yükleniyor...</p>
      </div>
    );
  }

  return (
    <div className="w-full h-full rounded-xl overflow-hidden shadow-2xl relative z-0 glass-panel">
      <MapContainer
        center={defaultPosition}
        zoom={4}
        scrollWheelZoom={true}
        style={{ height: "100%", width: "100%" }}
        className="z-0"
      >
        <TileLayer
          className="dark-map-tiles"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <LocationMarker currentKp={currentKp} onLocationSelect={() => {}} />
      </MapContainer>
      
      {/* Overlay to tell user they can click */}
      <div className="absolute top-4 left-1/2 transform -translate-x-1/2 z-[1000] pointer-events-none">
        <div className="bg-black/80 border border-[#00d2ff]/40 text-[#00d2ff] px-4 py-2 rounded-full text-xs font-bold tracking-widest uppercase shadow-[0_0_15px_rgba(0,210,255,0.3)] backdrop-blur-md">
          RİSK ANALİZİ İÇİN HARİTAYA TIKLAYIN
        </div>
      </div>
    </div>
  );
}
