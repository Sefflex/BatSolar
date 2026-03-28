"use client";

import { useEffect, useState } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const customIcon = new L.Icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

// A component to automatically move the map when coordinates change
function FlyToLocation({ center, onMapClick }: { center: [number, number], onMapClick: (lat: number, lng: number) => void }) {
  const map = useMap();
  
  useEffect(() => {
    map.flyTo(center, map.getZoom(), { animate: true, duration: 1.5 });
  }, [center, map]);

  useMapEvents({
    click(e) {
      onMapClick(e.latlng.lat, e.latlng.lng);
    },
  });

  return null;
}

export default function MapComponent({ 
  center,
  currentKp,
  onLocationSelect
}: { 
  center: [number, number], 
  currentKp: number,
  onLocationSelect: (lat: number, lng: number) => void
}) {
  const [isMounted, setIsMounted] = useState(false);
  
  useEffect(() => {
    setIsMounted(true);
  }, []);

  if (!isMounted) {
    return (
      <div className="w-screen h-screen flex items-center justify-center bg-black/90">
        <p className="text-white animate-pulse font-mono tracking-widest text-sm">HARİTA MOTORU BAŞLATILIYOR...</p>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 w-screen h-screen z-0 bg-black">
      <MapContainer
        center={center}
        zoom={5}
        scrollWheelZoom={true}
        zoomControl={false}
        className="w-full h-full z-0 dark-map-tiles"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FlyToLocation center={center} onMapClick={onLocationSelect} />
        <Marker position={center} icon={customIcon}>
          <Popup className="glass-popup">
            <div className="font-mono text-xs">
              <strong>Aktif Kordinat</strong><br/>
              [{center[0].toFixed(4)}, {center[1].toFixed(4)}]
            </div>
          </Popup>
        </Marker>
      </MapContainer>
    </div>
  );
}
