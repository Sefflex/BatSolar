"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import * as THREE from "three";

// react-globe.gl is a powerful 3D globe library built on Three.js
// It handles ALL coordinate mapping, textures, markers, and camera animations perfectly
// @ts-ignore - no type declarations available for this lib
import Globe from "react-globe.gl";

interface GlobeComponentProps {
  center: [number, number]; // [lat, lng]
  activeLayer: "none" | "aurora" | "sep" | "gic";
  simulatedKp: number;
  locationName?: string;
  centerVersion?: number;
  onGlobeClick?: (lat: number, lng: number) => void;
}

// ============================================================================
// TRUE KERNEL DENSITY ESTIMATION (KDE) HEATMAP ENGINE
// 
// This is the EXACT algorithm used by heatmap.js / Leaflet.heat:
// 1. Create an off-screen canvas (equirectangular projection)
// 2. For each data point, paint a Gaussian radial brush in GRAYSCALE
//    (overlapping brushes ADD intensity = density estimation)
// 3. Read back pixels and remap grayscale intensity -> color palette
//    (transparent -> blue -> green -> yellow -> orange -> red)
// 4. Apply this canvas as a texture on a transparent sphere (R=100.5)
//    slightly larger than the globe (R=100), so it wraps the surface
// ============================================================================

const CANVAS_W = 2048;
const CANVAS_H = 1024;

// Standard scientific heatmap color palette (256 RGBA entries)
// Maps intensity 0..255 -> transparent..blue..green..yellow..red
function createHeatmapPalette(): Uint8ClampedArray {
  const palette = new Uint8ClampedArray(256 * 4);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let r: number, g: number, b: number, a: number;

    if (t < 0.05) {
      // Near-zero: fully transparent
      r = 0; g = 0; b = 0; a = 0;
    } else if (t < 0.25) {
      // Low density: blue -> cyan
      const s = (t - 0.05) / 0.20;
      r = 0;
      g = Math.round(s * 130);
      b = Math.round(80 + s * 175);
      a = Math.round(40 + s * 80);
    } else if (t < 0.45) {
      // Medium-low: cyan -> green
      const s = (t - 0.25) / 0.20;
      r = 0;
      g = Math.round(130 + s * 125);
      b = Math.round(255 - s * 200);
      a = Math.round(120 + s * 40);
    } else if (t < 0.65) {
      // Medium: green -> yellow
      const s = (t - 0.45) / 0.20;
      r = Math.round(s * 255);
      g = 255;
      b = Math.round(55 - s * 55);
      a = Math.round(160 + s * 30);
    } else if (t < 0.85) {
      // Medium-high: yellow -> orange
      const s = (t - 0.65) / 0.20;
      r = 255;
      g = Math.round(255 - s * 130);
      b = 0;
      a = Math.round(190 + s * 30);
    } else {
      // High density: orange -> red
      const s = (t - 0.85) / 0.15;
      r = 255;
      g = Math.round(125 - s * 125);
      b = 0;
      a = Math.round(220 + s * 35);
    }

    palette[i * 4 + 0] = r;
    palette[i * 4 + 1] = g;
    palette[i * 4 + 2] = b;
    palette[i * 4 + 3] = a;
  }
  return palette;
}

// Convert lat/lng to equirectangular canvas pixel coordinates
function latLngToXY(lat: number, lng: number): [number, number] {
  const x = ((lng + 180) / 360) * CANVAS_W;
  const y = ((90 - lat) / 180) * CANVAS_H;
  return [x, y];
}

// Generate heatmap data points based on layer type and Kp intensity
function generateHeatPoints(
  layer: "aurora" | "sep" | "gic",
  kp: number
): { x: number; y: number; radius: number; intensity: number }[] {
  const points: { x: number; y: number; radius: number; intensity: number }[] = [];
  
  // Base brush radius scales with Kp (this is the SPREAD, not color)
  // Canvas is 2048x1024. After cos(lat) compensation, radius on sphere ≈ radius/5.7 degrees.
  // We want moderate but visible coverage with natural overlap for density effect.
  const baseRadius = 25 + kp * 8; // 25px at Kp0 (~4°), 97px at Kp9 (~17°)
  const pointCount = Math.floor(20 + kp * 10); // gradual density increase
  const intensity = Math.min(0.7, 0.15 + kp * 0.06); // builds slowly, overlaps create density

  // Use a seeded-like approach with a fixed set of random values
  // so the heatmap doesn't flicker on every re-render
  const seed = layer === "aurora" ? 1 : layer === "gic" ? 2 : 3;
  const pseudoRandom = (i: number, offset: number) => {
    const x = Math.sin(seed * 1000 + i * 127.1 + offset * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  if (layer === "aurora") {
    // Aurora: polar regions, expanding equatorward with higher Kp
    const minLat = Math.max(40, 78 - kp * 4);
    
    for (let i = 0; i < pointCount; i++) {
      const lng = (pseudoRandom(i, 0) - 0.5) * 360;
      // North
      const latN = minLat + pseudoRandom(i, 1) * (90 - minLat);
      const [xN, yN] = latLngToXY(latN, lng);
      points.push({ x: xN, y: yN, radius: baseRadius * (0.7 + pseudoRandom(i, 2) * 0.6), intensity });
      // South
      const latS = -minLat - pseudoRandom(i, 3) * (90 - minLat);
      const [xS, yS] = latLngToXY(latS, lng);
      points.push({ x: xS, y: yS, radius: baseRadius * (0.7 + pseudoRandom(i, 4) * 0.6), intensity });
    }
  } else if (layer === "gic") {
    // GIC: mid-latitude continental regions (30-65 deg)
    for (let i = 0; i < pointCount; i++) {
      const lng = (pseudoRandom(i, 0) - 0.5) * 360;
      const isNorth = pseudoRandom(i, 5) > 0.4; // Bias towards northern hemisphere (more infrastructure)
      const lat = isNorth
        ? 25 + pseudoRandom(i, 1) * 40
        : -(25 + pseudoRandom(i, 1) * 35);
      const [x, y] = latLngToXY(lat, lng);
      points.push({ x, y, radius: baseRadius * (0.8 + pseudoRandom(i, 2) * 0.5), intensity });
    }
  } else if (layer === "sep") {
    // SEP: global radiation, concentrated at poles but spreading everywhere
    for (let i = 0; i < pointCount * 2; i++) {
      const lng = (pseudoRandom(i, 0) - 0.5) * 360;
      const lat = (pseudoRandom(i, 1) - 0.5) * 160; // pole to pole
      const [x, y] = latLngToXY(lat, lng);
      points.push({ x, y, radius: baseRadius * (0.6 + pseudoRandom(i, 2) * 0.8), intensity: intensity * 0.8 });
    }
  }

  return points;
}

// Paint the actual heatmap onto a canvas and return it
function renderHeatmapCanvas(
  layer: "aurora" | "sep" | "gic",
  kp: number
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext("2d")!;

  if (layer === "aurora") {
    // ================================================================
    // AURORA: Direct latitude-based gradient bands (NO random points)
    // Pole = most intense (red), fading to yellow, green, blue as you
    // move toward equator. Below the boundary = transparent.
    // ================================================================
    const minLat = Math.max(35, 78 - kp * 4); // boundary latitude
    // How wide the aurora band is (in degrees from pole to boundary)
    const bandWidth = 90 - minLat; // e.g. Kp=5 → 78-20=58° min → band=32°

    const imageData = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);
    const pixels = imageData.data;

    for (let y = 0; y < CANVAS_H; y++) {
      // Convert pixel row to latitude
      const lat = 90 - (y / CANVAS_H) * 180; // +90 at top, -90 at bottom
      const absLat = Math.abs(lat);

      if (absLat < minLat) continue; // below aurora boundary, skip

      // Normalized position: 0 at boundary, 1 at pole
      const t = (absLat - minLat) / bandWidth;
      // Intensity: strongest near pole, fading toward boundary
      // Use a smooth curve for natural falloff
      const intensity = Math.pow(t, 0.6) * 255; // 0-255 range for palette lookup

      for (let x = 0; x < CANVAS_W; x++) {
        const idx = (y * CANVAS_W + x) * 4;
        // Paint grayscale intensity (will be remapped to palette later)
        pixels[idx] = Math.min(255, intensity);     // R (used as intensity)
        pixels[idx + 1] = 0;
        pixels[idx + 2] = 0;
        pixels[idx + 3] = 255; // fully opaque placeholder
      }
    }

    ctx.putImageData(imageData, 0, 0);

  } else {
    // ================================================================
    // GIC & SEP: Keep scatter-brush approach (will improve later)
    // ================================================================
    const points = generateHeatPoints(layer, kp);

    for (const p of points) {
      ctx.save();
      ctx.translate(p.x, p.y);

      const latRadians = (0.5 - p.y / CANVAS_H) * Math.PI;
      const cosLat = Math.cos(latRadians);
      const scaleX = Math.max(0.15, cosLat);
      ctx.scale(scaleX, 1);

      const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, p.radius);
      gradient.addColorStop(0, `rgba(255, 255, 255, ${p.intensity})`);
      gradient.addColorStop(0.25, `rgba(255, 255, 255, ${p.intensity * 0.5})`);
      gradient.addColorStop(0.55, `rgba(255, 255, 255, ${p.intensity * 0.15})`);
      gradient.addColorStop(0.8, `rgba(255, 255, 255, ${p.intensity * 0.03})`);
      gradient.addColorStop(1, "rgba(255, 255, 255, 0)");

      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  // Step 2: Read back pixels and remap grayscale -> heatmap color palette
  const palette = createHeatmapPalette();
  const imageData = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);
  const pixels = imageData.data;

  for (let i = 0; i < pixels.length; i += 4) {
    // The red channel holds the accumulated intensity (since we painted white)
    const intensity = pixels[i]; // 0-255
    const paletteIdx = intensity * 4;

    pixels[i + 0] = palette[paletteIdx + 0]; // R
    pixels[i + 1] = palette[paletteIdx + 1]; // G
    pixels[i + 2] = palette[paletteIdx + 2]; // B
    pixels[i + 3] = palette[paletteIdx + 3]; // A
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

export default function GlobeComponent({
  center,
  activeLayer,
  simulatedKp,
  locationName,
  centerVersion,
  onGlobeClick,
}: GlobeComponentProps) {
  const globeRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const heatmapMeshRef = useRef<THREE.Mesh | null>(null);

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

  // ========================================================================
  // HEATMAP TEXTURE SPHERE INJECTION
  // This adds/removes a transparent sphere with the heatmap texture
  // directly into the Three.js scene managed by react-globe.gl
  // ========================================================================
  useEffect(() => {
    if (!globeRef.current) return;

    const globe = globeRef.current;
    const scene = globe.scene();
    if (!scene) return;

    // Remove old heatmap mesh if it exists
    if (heatmapMeshRef.current) {
      scene.remove(heatmapMeshRef.current);
      heatmapMeshRef.current.geometry.dispose();
      if (heatmapMeshRef.current.material instanceof THREE.Material) {
        (heatmapMeshRef.current.material as THREE.MeshBasicMaterial).map?.dispose();
        heatmapMeshRef.current.material.dispose();
      }
      heatmapMeshRef.current = null;
    }

    if (activeLayer === "none") return;

    // Generate the heatmap canvas texture
    const heatmapCanvas = renderHeatmapCanvas(activeLayer, simulatedKp);
    const texture = new THREE.CanvasTexture(heatmapCanvas);
    texture.needsUpdate = true;

    // Create a sphere clearly above the globe surface to avoid z-fighting with graticules
    // Globe radius = 100, graticules sit right on it. R=102 gives clean separation.
    const geometry = new THREE.SphereGeometry(102, 128, 64);
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: 0.7,
      side: THREE.FrontSide,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);
    heatmapMeshRef.current = mesh;

    // Cleanup
    return () => {
      if (heatmapMeshRef.current && scene) {
        scene.remove(heatmapMeshRef.current);
        heatmapMeshRef.current.geometry.dispose();
        if (heatmapMeshRef.current.material instanceof THREE.Material) {
          (heatmapMeshRef.current.material as THREE.MeshBasicMaterial).map?.dispose();
          heatmapMeshRef.current.material.dispose();
        }
        heatmapMeshRef.current = null;
      }
    };
  }, [activeLayer, simulatedKp]);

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
