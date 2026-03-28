"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";

// react-globe.gl is a powerful 3D globe library built on Three.js
// It handles ALL coordinate mapping, textures, markers, and camera animations perfectly
// @ts-ignore - no type declarations available for this lib
import Globe from "react-globe.gl";

interface GlobeComponentProps {
  center: [number, number]; // [lat, lng]
  showHeatmap: boolean;
  locationName?: string;
  centerVersion?: number;
  onGlobeClick?: (lat: number, lng: number) => void;
}

export default function GlobeComponent({
  center,
  showHeatmap,
  locationName,
  centerVersion,
  onGlobeClick,
}: GlobeComponentProps) {
  const globeRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);

  // Marker state
  const [markerData, setMarkerData] = useState<any[]>([]);
  const [ringData, setRingData] = useState<any[]>([]);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });

  // Responsive dimensions
  useEffect(() => {
    const update = () => {
      setDimensions({ width: window.innerWidth, height: window.innerHeight });
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  // FLY TO + MARKER when coordinates change
  useEffect(() => {
    if (!globeRef.current) return;

    const globe = globeRef.current;

    // Animate camera to the selected coordinates
    globe.pointOfView(
      { lat: center[0], lng: center[1], altitude: 1.8 },
      1200 // Animation duration in ms
    );

    // Set marker at this position
    setMarkerData([
      {
        lat: center[0],
        lng: center[1],
        label: locationName || `${center[0].toFixed(2)}, ${center[1].toFixed(2)}`,
        color: "#0A84FF",
        size: 0.6,
      },
    ]);

    // Set pulsing ring
    setRingData([
      {
        lat: center[0],
        lng: center[1],
        maxR: 3,
        propagationSpeed: 2,
        repeatPeriod: 800,
        color: () => "rgba(10, 132, 255, 0.6)",
      },
    ]);
  }, [center, centerVersion, locationName]);

  // Label position update (3D→2D screen projection)
  useEffect(() => {
    if (!globeRef.current || !labelRef.current) return;
    
    const interval = setInterval(() => {
      if (!globeRef.current || !labelRef.current || markerData.length === 0) return;
      
      const globe = globeRef.current;
      const coords = globe.getScreenCoords(center[0], center[1], 0.05);
      
      if (coords && coords.x !== undefined && coords.y !== undefined) {
        // Check if the point is on the visible side of the globe
        const pov = globe.pointOfView();
        const latDiff = Math.abs(pov.lat - center[0]);
        const lngDiff = Math.abs(pov.lng - center[1]);
        
        if (latDiff < 80 && lngDiff < 80) {
          labelRef.current.style.transform = `translate(-50%, -100%) translate(${coords.x}px, ${coords.y - 20}px)`;
          labelRef.current.style.opacity = "1";
        } else {
          labelRef.current.style.opacity = "0";
        }
      }
    }, 50); // 20fps label updates
    
    return () => clearInterval(interval);
  }, [center, markerData]);

  // Globe click handler
  const handleGlobeClick = useCallback(
    (coords: { lat: number; lng: number }) => {
      if (onGlobeClick && coords) {
        onGlobeClick(coords.lat, coords.lng);
      }
    },
    [onGlobeClick]
  );

  return (
    <div ref={containerRef} className="w-full h-full relative">
      <Globe
        ref={globeRef}
        width={dimensions.width}
        height={dimensions.height}
        // Earth appearance
        globeImageUrl="//unpkg.com/three-globe/example/img/earth-blue-marble.jpg"
        bumpImageUrl="//unpkg.com/three-globe/example/img/earth-topology.png"
        backgroundImageUrl="//unpkg.com/three-globe/example/img/night-sky.png"
        // Atmosphere
        atmosphereColor="#4facfe"
        atmosphereAltitude={0.2}
        showAtmosphere={true}
        // Auto-rotate (stops when user interacts)
        animateIn={true}
        // Point markers (blue dot)
        pointsData={markerData}
        pointLat="lat"
        pointLng="lng"
        pointColor="color"
        pointAltitude={0.01}
        pointRadius="size"
        // Rings (pulsing radar)
        ringsData={ringData}
        ringLat="lat"
        ringLng="lng"
        ringMaxRadius="maxR"
        ringPropagationSpeed="propagationSpeed"
        ringRepeatPeriod="repeatPeriod"
        ringColor="color"
        // Heatmap overlay (via hex)
        showGraticules={true}
        // Click handler
        onGlobeClick={handleGlobeClick}
      />

      {/* Floating location label */}
      <div
        ref={labelRef}
        className="fixed z-20 pointer-events-none transition-opacity duration-300"
        style={{ opacity: 0, top: 0, left: 0 }}
      >
        <div className="bg-black/80 backdrop-blur-xl border border-white/20 text-white px-4 py-2 rounded-2xl text-sm font-medium shadow-[0_0_20px_rgba(10,132,255,0.4)] flex items-center gap-3">
          <div className="w-2 h-2 rounded-full bg-[#0a84ff] animate-pulse shadow-[0_0_10px_#0a84ff]" />
          {locationName || "Seçilen Konum"}
        </div>
      </div>
    </div>
  );
}
