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
  showSolarSim?: boolean;
  cmeSpeed?: number; // km/s
  helicity?: "CW" | "CCW";
  currentHour?: number;
  flareClass?: string;
  riskLevel?: string;
  threatScore?: number;
  locationName?: string;
  centerVersion?: number;
  onGlobeClick?: (lat: number, lng: number) => void;
  onHeatmapGenerated?: (intensityData: Uint8Array) => void;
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

// Heatmap generation is computationally handled directly via pixel loop models.
// Paint the actual heatmap onto a canvas and return it along with raw intensities
function renderHeatmapCanvas(
  layer: "aurora" | "sep" | "gic",
  kp: number,
  currentHour: number = 12
): { canvas: HTMLCanvasElement; intensityData: Uint8Array } {
  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext("2d")!;

  if (layer === "aurora") {
    // ================================================================
    // SCIENTIFIC AURORA KDE: OVATION-like Ring Model
    // Incorporates Magnetic Pole offset, Ring Topology, Day/Night asymmetry,
    // and Procedural wave noise for organic plasma distortion.
    // ================================================================
    const imageData = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);
    const pixels = imageData.data;

    // 1. Magnetic Poles Approximation
    const nPoleLat = 80, nPoleLng = -72;
    const sPoleLat = -80, sPoleLng = 108;

    const rad = Math.PI / 180;
    const nLatRad = nPoleLat * rad;
    const sLatRad = sPoleLat * rad;

    // 2. Kp-based Structural Parameters
    const baseRadius = 14 + kp * 1.5;     // Oval radius from pole in degrees
    const baseThickness = 4.0 + kp * 0.5; // Gaussian falloff thickness

    // Sun is at solarLng. Nightside is opposite.
    const solarLng = 180 - (currentHour * 15);
    const nightLng = (solarLng + 180) % 360;

    for (let y = 0; y < CANVAS_H; y++) {
      const lat = 90 - (y / CANVAS_H) * 180; // +90 to -90
      const isNorth = lat > 0;

      // Optimization: Skip equatorial latitudes to save CPU cycles
      if (Math.abs(lat) < 40) continue;

      const pLat = isNorth ? nPoleLat : sPoleLat;
      const pLng = isNorth ? nPoleLng : sPoleLng;
      const pLatRad = isNorth ? nLatRad : sLatRad;
      const latRad = lat * rad;
      const cosLatRad = Math.cos(latRad);
      const cosPLatRad = Math.cos(pLatRad);

      for (let x = 0; x < CANVAS_W; x++) {
        const lng = (x / CANVAS_W) * 360 - 180; // -180 to +180

        // 3. Angular Distance to Magnetic Pole (Haversine Formula)
        const dLat = (pLat - lat) * rad;
        const dLng = (pLng - lng) * rad;
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          cosLatRad * cosPLatRad *
          Math.sin(dLng / 2) * Math.sin(dLng / 2);
        const angularDist = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) / rad;

        // Skip pixels far from the poles quickly
        if (angularDist > 45) continue;

        // 4. Day/Night Asymmetry Factor
        // Shortest angular distance between this longitude and the perfect nightside longitude
        let distToNight = Math.abs(lng - nightLng);
        if (distToNight > 180) distToNight = 360 - distToNight;
        const nightFactor = 1 - (distToNight / 180); // 1.0 at night, 0.0 at day

        // The oval is pulled equator-ward and gets thicker/brighter on the night side
        const ringRadius = baseRadius + nightFactor * 5.0;
        const ringThickness = baseThickness + nightFactor * 2.5;
        const intensityMultiplier = 0.35 + nightFactor * 0.65; // Much brighter at night

        // 5. Procedural Noise (Plasma Waves)
        // Combine a slow wave with a fast wave based on Longitude and Latitude
        const noise = Math.sin(lng * 6 * rad) * 1.2 +
          Math.cos((lng * 12 + lat * 8) * rad) * 0.6;

        // 6. Final Intensity Calculation
        const effectiveDist = angularDist + noise;
        const distFromRing = Math.abs(effectiveDist - ringRadius);

        // Gaussian bell curve falloff from the inner ring radius
        const intensity = Math.exp(-(distFromRing * distFromRing) / (ringThickness * ringThickness)) * 255 * intensityMultiplier;

        if (intensity > 3) {
          const idx = (y * CANVAS_W + x) * 4;
          pixels[idx] = Math.min(255, intensity); // Red channel used as grayscale accumulator
          pixels[idx + 1] = 0;
          pixels[idx + 2] = 0;
          pixels[idx + 3] = 255; // Placeholder Alpha
        }
      }
    }

    ctx.putImageData(imageData, 0, 0);

  } else if (layer === "sep") {
    // ================================================================
    // SCIENTIFIC SEP KDE: Polar Cap Absorption (PCA) Model
    // Solar Energetic Particles (SEP) enter Earth along open magnetic
    // field lines at the poles, creating a solid radiation "cap" that
    // expands deeply into mid-latitudes during severe events.
    // ================================================================
    const imageData = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);
    const pixels = imageData.data;

    // 1. Magnetic Poles Approximation (consistent with Aurora)
    const nPoleLat = 80, nPoleLng = -72;
    const sPoleLat = -80, sPoleLng = 108;
    const rad = Math.PI / 180;

    // 2. Kp-based PCA Cap Size
    // Realistic PCA expansion: Kp=0 -> ~10 deg, Kp=9 -> ~28 deg (reaching ~52° Lat)
    const capRadius = 10 + kp * 2.0; 
    
    // Sun is at solarLng. Nightside is opposite.
    const solarLng = 180 - (currentHour * 15);
    const nightLng = (solarLng + 180) % 360;
    
    for (let y = 0; y < CANVAS_H; y++) {
      const lat = 90 - (y / CANVAS_H) * 180; // +90 to -90
      const isNorth = lat > 0;
      
      // Optimization: Only skip extreme equator to allow large caps and SAA
      if (Math.abs(lat) < 15 && Math.abs(lat) > -15) continue; 
      
      const pLat = isNorth ? nPoleLat : sPoleLat;
      const pLng = isNorth ? nPoleLng : sPoleLng;
      const pLatRad = isNorth ? nPoleLat * rad : sPoleLat * rad;
      const latRad = lat * rad;
      const cosLatRad = Math.cos(latRad);
      const cosPLatRad = Math.cos(pLatRad);
      
      for (let x = 0; x < CANVAS_W; x++) {
        const lng = (x / CANVAS_W) * 360 - 180;
        
        // --- 1. Polar Cap Absorption (PCA) Model ---
        const dLat = (pLat - lat) * rad;
        const dLng = (pLng - lng) * rad;
        const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
                  cosLatRad * cosPLatRad *
                  Math.sin(dLng/2) * Math.sin(dLng/2);
        const angularDist = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) / rad;
        
        // Day/Night Asymmetry (Magnetotail pulling) for SEP cap
        let distToNight = Math.abs(lng - nightLng);
        if (distToNight > 180) distToNight = 360 - distToNight;
        const nightFactor = 1 - (distToNight / 180);
        
        // Cap extends slightly further on the night side (+4 degrees max)
        const localCapRadius = capRadius + nightFactor * 4.0; 
        
        let intensity = 0;
        
        if (angularDist <= localCapRadius + 15) {
          // Subtle Edge Noise
          const noise = Math.sin((lng * 2 + lat * 3) * rad) * 0.5;
          const effectiveDist = Math.max(0, angularDist + noise);
          
          const coreRadius = localCapRadius * 0.4;
          
          if (effectiveDist <= coreRadius) {
            intensity = 255;
          } else {
            const edgeDist = effectiveDist - coreRadius;
            const falloffRange = localCapRadius - coreRadius;
            intensity = Math.exp(-(edgeDist * edgeDist) / (falloffRange * falloffRange * 0.45)) * 255;
          }
        }
        
        // --- 2. South Atlantic Anomaly (SAA) ---
        // Massive radiation weak point over Brazil / South Atlantic
        const saaLat = -25, saaLng = -45;
        const dSaaLat = (saaLat - lat) * rad;
        const dSaaLng = (saaLng - lng) * rad;
        const aSaa = Math.sin(dSaaLat/2) * Math.sin(dSaaLat/2) + 
                     Math.cos(saaLat*rad) * cosLatRad * Math.sin(dSaaLng/2) * Math.sin(dSaaLng/2);
        const saaDist = 2 * Math.atan2(Math.sqrt(aSaa), Math.sqrt(1 - aSaa)) / rad;
        
        let saaIntensity = 0;
        const saaRadius = 15 + kp * 0.8; // Expands heavily during storms
        if (saaDist < saaRadius * 1.5) {
            // Very soft, diffuse radiation cloud over SAA
            saaIntensity = Math.exp(-(saaDist * saaDist) / (saaRadius * saaRadius * 0.35)) * 180 * (0.4 + kp/15);
        }

        // Combine max intensity of PCA and SAA
        intensity = Math.max(intensity, saaIntensity);

        if (intensity > 3) {
          const idx = (y * CANVAS_W + x) * 4;
          pixels[idx] = Math.min(255, intensity);
          pixels[idx + 1] = 0;
          pixels[idx + 2] = 0;
          pixels[idx + 3] = 255;
        }
      }
    }

    ctx.putImageData(imageData, 0, 0);

  } else if (layer === "gic") {
    // ================================================================
    // MACRO GIC RISK CORRIDOR MODEL (Heatmap)
    // A thick, intense sub-auroral "donut" that represents the regions 
    // experiencing extreme magnetic induction (dB/dt) on the ground.
    // Scales strongly with Kp and has night-side substorm amplification.
    // ================================================================
    const imageData = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);
    const pixels = imageData.data;

    // Magnetic Poles Approximation
    const nPoleLat = 80, nPoleLng = -72;
    const sPoleLat = -80, sPoleLng = 108;

    const rad = Math.PI / 180;
    const nLatRad = nPoleLat * rad;
    const sLatRad = sPoleLat * rad;

    // 2. Kp-based Structural Parameters for GIC Corridor
    // The Electrojet pushes equatorward significantly under high Kp.
    const riskCenterRadius = 15 + kp * 2.5;     // Angular distance from pole to center of risk band
    const riskThickness = 8.0 + kp * 1.5;       // Very thick band (covers entire countries)
    
    // Sun & Nightside positioning
    const solarLng = 180 - (currentHour * 15);
    const nightLng = (solarLng + 180) % 360;

    for (let y = 0; y < CANVAS_H; y++) {
      const lat = 90 - (y / CANVAS_H) * 180; // +90 to -90
      const isNorth = lat > 0;

      // GIC is generally a middle-to-high latitude phenomenon. Skip extremes to save ops.
      if (Math.abs(lat) < 20) continue; 
      
      const pLat = isNorth ? nPoleLat : sPoleLat;
      const pLng = isNorth ? nPoleLng : sPoleLng;
      const pLatRad = isNorth ? nLatRad : sLatRad;
      const latRad = lat * rad;
      const cosLatRad = Math.cos(latRad);
      const cosPLatRad = Math.cos(pLatRad);
      
      for (let x = 0; x < CANVAS_W; x++) {
        const lng = (x / CANVAS_W) * 360 - 180;

        // 3. Angular Distance
        const dLat = (pLat - lat) * rad;
        const dLng = (pLng - lng) * rad;
        const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
                  cosLatRad * cosPLatRad *
                  Math.sin(dLng/2) * Math.sin(dLng/2);
        const angularDist = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) / rad;
        
        // Fast skip bounds
        if (angularDist < 5 || angularDist > riskCenterRadius + riskThickness * 2.5) continue;

        // 4. Day/Night Asymmetry (Substorms induce massive dB/dt on the nightside)
        let distToNight = Math.abs(lng - nightLng);
        if (distToNight > 180) distToNight = 360 - distToNight;
        const nightFactor = 1 - (distToNight / 180); 

        // Nightside pushes further toward equator and gets significantly thicker
        const localCenter = riskCenterRadius + nightFactor * 6.0; 
        const localThickness = riskThickness + nightFactor * 4.0; 

        // 5. Ground Induction Noise (Crackle)
        // We use slightly higher frequency noise than Aurora to simulate localized ground conductivity hotspots
        const crackle = Math.sin((lng * 12 + lat * 10) * rad) * 1.8 + Math.cos((lng * 8 - lat * 5) * rad);
        
        const effectiveDist = angularDist + crackle;
        const distFromCenter = Math.abs(effectiveDist - localCenter);

        // 6. Intensity Calculation (Gaussian Corridor)
        // A thick corridor with smooth edges.
        let intensity = Math.exp(-(distFromCenter * distFromCenter) / (localThickness * localThickness * 0.45)) * 255;
        
        // Boost intensity massively during storms and on nightside
        intensity *= Math.min(1.0, (0.4 + kp/12) * (0.6 + nightFactor * 0.6));

        if (intensity > 3) {
          const idx = (y * CANVAS_W + x) * 4;
          pixels[idx] = Math.max(pixels[idx], Math.min(255, intensity)); 
          pixels[idx + 1] = 0;
          pixels[idx + 2] = 0;
          pixels[idx + 3] = Math.max(pixels[idx + 3], 255); // Alpha placeholder
        }
      }
    }
    ctx.putImageData(imageData, 0, 0);
  }

  // Step 2: Read back pixels and remap grayscale -> heatmap color palette
  const palette = createHeatmapPalette();
  const finalImageData = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);
  const finalPixels = finalImageData.data;
  
  // We extract a 1D mapping of just the intensity (0-255) for the parent UI to read in O(1)
  const intensityData = new Uint8Array(CANVAS_W * CANVAS_H);

  for (let i = 0; i < finalPixels.length; i += 4) {
    // The red channel holds the accumulated intensity (since we painted white/red)
    const intensity = finalPixels[i]; // 0-255
    intensityData[i / 4] = intensity;
    
    // Skip completely transparent mathematical voids to save ops
    if (intensity === 0) {
      finalPixels[i + 3] = 0;
      continue;
    }
    
    const paletteIdx = intensity * 4;

    finalPixels[i + 0] = palette[paletteIdx + 0]; // R
    finalPixels[i + 1] = palette[paletteIdx + 1]; // G
    finalPixels[i + 2] = palette[paletteIdx + 2]; // B
    finalPixels[i + 3] = palette[paletteIdx + 3]; // A
  }

  ctx.putImageData(finalImageData, 0, 0);
  return { canvas, intensityData };
}

export default function GlobeComponent({
  center,
  activeLayer,
  simulatedKp,
  showSolarSim = false,
  cmeSpeed = 400,
  helicity = "CW",
  currentHour = 12,
  flareClass = "N/A",
  riskLevel = "Düşük",
  threatScore = 0,
  locationName,
  centerVersion,
  onGlobeClick,
  onHeatmapGenerated,
}: GlobeComponentProps) {
  const globeRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const heatmapMeshRef = useRef<THREE.Mesh | null>(null);
  const solarGroupRef = useRef<THREE.Group | null>(null);
  const animFrameRef = useRef<number>(0);
  const prevAltitudeRef = useRef<number>(1.8);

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

    if (activeLayer === "none") {
      if (onHeatmapGenerated) onHeatmapGenerated(new Uint8Array(CANVAS_W * CANVAS_H));
      return;
    }

    // Generate the heatmap canvas texture and the raw pixel intensities
    const { canvas: heatmapCanvas, intensityData } = renderHeatmapCanvas(activeLayer, simulatedKp, currentHour);
    const texture = new THREE.CanvasTexture(heatmapCanvas);
    texture.needsUpdate = true;
    
    // Dispatch identical dataset up to the parent to perfectly sync numbers & text to screen graphics
    if (onHeatmapGenerated) {
       onHeatmapGenerated(intensityData);
    }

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
    mesh.rotation.y = -Math.PI / 2;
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
  }, [activeLayer, simulatedKp, currentHour]);

  // ========================================================================
  // DYNAMIC DAY/NIGHT TERMINATOR LIGHTING
  // ========================================================================
  useEffect(() => {
    if (!globeRef.current) return;
    const scene = globeRef.current.scene();
    if (!scene) return;

    // Calculate dynamic 3D Sun position based on Earth Time
    const rad = Math.PI / 180;
    const solarLng = 180 - (currentHour * 15);
    const SUN_DIST = 600;
    const sunPos = new THREE.Vector3(
      SUN_DIST * Math.sin(solarLng * rad), 
      0, 
      SUN_DIST * Math.cos(solarLng * rad)
    );

    // Override library default ambient light for stark realistic contrast
    let sunLightFound = false;
    scene.children.forEach((c: any) => {
      // Extract library's default Ambientlight
      if (c.type === 'AmbientLight') {
         c.intensity = 0.05; // Make night side perfectly dark (but barely visible)
      }
      // Repurpose or move the DirectionalLight to act as our true Sun
      if (c.type === 'DirectionalLight') {
         c.position.copy(sunPos);
         c.intensity = 2.5; // Blinding bright sun
         sunLightFound = true;
      }
    });

    // Fallback if the scene doesn't have a directional light
    if (!sunLightFound) {
       const lightName = "GeophysicalSunLight";
       const existingLight = scene.getObjectByName(lightName);
       if (existingLight) {
          existingLight.position.copy(sunPos);
       } else {
          const dl = new THREE.DirectionalLight(0xffffff, 2.5);
          dl.name = lightName;
          dl.position.copy(sunPos);
          scene.add(dl);
       }
    }
  }, [currentHour]);

  // ========================================================================
  // SUN-EARTH PARKER SPIRAL SIMULATION
  // ========================================================================
  useEffect(() => {
    if (!globeRef.current) return;
    const globe = globeRef.current;
    const scene = globe.scene();
    if (!scene) return;

    // Cleanup previous
    if (solarGroupRef.current) {
      scene.remove(solarGroupRef.current);
      solarGroupRef.current.traverse((obj: any) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (obj.material.map) obj.material.map.dispose();
          obj.material.dispose();
        }
      });
      solarGroupRef.current = null;
    }
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = 0;
    }

    if (!showSolarSim) {
      // Zoom back in
      globe.pointOfView({ altitude: prevAltitudeRef.current }, 1000);
      return;
    }

    // Save current altitude and zoom out
    const pov = globe.pointOfView();
    prevAltitudeRef.current = pov.altitude || 1.8;
    globe.pointOfView({ altitude: 5.5 }, 1200);

    const group = new THREE.Group();
    // Dynamic sun position calculation tracking currentHour directly
    const rad = Math.PI / 180;
    const solarLng = 180 - (currentHour * 15);
    const SUN_DIST = 600;
    const SUN_POS = new THREE.Vector3(
      SUN_DIST * Math.sin(solarLng * rad), 
      0, 
      SUN_DIST * Math.cos(solarLng * rad)
    );
    const EARTH_POS = new THREE.Vector3(0, 0, 0); // Globe is at origin

    // ---- SUN SPHERE ----
    const sunGeo = new THREE.SphereGeometry(80, 64, 32);
    const sunMat = new THREE.MeshBasicMaterial({ color: 0xffaa00 });
    const sunMesh = new THREE.Mesh(sunGeo, sunMat);
    sunMesh.position.copy(SUN_POS);
    group.add(sunMesh);

    // ---- SUN GLOW (inner halo) ----
    const glowGeo = new THREE.SphereGeometry(100, 32, 16);
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xffdd44,
      transparent: true,
      opacity: 0.15,
      side: THREE.BackSide,
    });
    const glowMesh = new THREE.Mesh(glowGeo, glowMat);
    glowMesh.position.copy(SUN_POS);
    group.add(glowMesh);

    // ---- SUN CORONA (outer glow) ----
    const coronaGeo = new THREE.SphereGeometry(130, 32, 16);
    const coronaMat = new THREE.MeshBasicMaterial({
      color: 0xff8800,
      transparent: true,
      opacity: 0.06,
      side: THREE.BackSide,
    });
    const coronaMesh = new THREE.Mesh(coronaGeo, coronaMat);
    coronaMesh.position.copy(SUN_POS);
    group.add(coronaMesh);

    // ---- PARKER SPIRAL CURVE ----
    // Physics: Parker spiral angle depends on solar wind speed
    // tan(φ) = ωr/v, where ω = 2π/25.4 days (solar rotation)
    // Slow wind (400 km/s) → ~45° → more spiral turns
    // Fast CME (1500 km/s) → ~15° → nearly straight
    const spiralTurns = Math.max(1, 5 - (cmeSpeed / 400)); // 400→4 turns, 800→3, 1500→1.25
    const spiralAmplitude = 55; // visible but not overwhelming
    const spiralPoints: THREE.Vector3[] = [];
    const STEPS = 300;
    const direction = helicity === "CW" ? 1 : -1;

    for (let i = 0; i <= STEPS; i++) {
      const t = i / STEPS;
      const x = SUN_POS.x + (EARTH_POS.x - SUN_POS.x) * t;
      const angle = t * spiralTurns * Math.PI * 2 * direction;
      const decay = 1 - t * 0.4; // spiral loosens slightly near Earth
      const y = Math.sin(angle) * spiralAmplitude * decay;
      const z = Math.cos(angle) * spiralAmplitude * decay;
      spiralPoints.push(new THREE.Vector3(x, y, z));
    }

    const spiralCurve = new THREE.CatmullRomCurve3(spiralPoints);
    const tubeGeo = new THREE.TubeGeometry(spiralCurve, 300, 2, 8, false);
    const tubeMat = new THREE.MeshBasicMaterial({
      color: 0xff6600,
      transparent: true,
      opacity: 0.35,
    });
    const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
    group.add(tubeMesh);

    // ---- ANIMATED PARTICLES ----
    const PARTICLE_COUNT = 8;
    const particles: THREE.Mesh[] = [];
    const particleOffsets: number[] = [];
    const particleGeo = new THREE.SphereGeometry(3, 16, 8);
    const particleMat = new THREE.MeshBasicMaterial({
      color: 0xffcc00,
      transparent: true,
      opacity: 0.9,
    });

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = new THREE.Mesh(particleGeo, particleMat.clone());
      particles.push(p);
      particleOffsets.push(i / PARTICLE_COUNT); // evenly distributed
      group.add(p);
    }

    // ---- INFO LABEL (using a sprite with canvas texture) ----
    const labelCanvas = document.createElement('canvas');
    labelCanvas.width = 600;
    labelCanvas.height = 180;
    const lctx = labelCanvas.getContext('2d')!;
    lctx.fillStyle = 'rgba(0,0,0,0.75)';
    lctx.roundRect(0, 0, 600, 180, 20);
    lctx.fill();
    lctx.strokeStyle = 'rgba(255,140,0,0.4)';
    lctx.lineWidth = 2;
    lctx.roundRect(0, 0, 600, 180, 20);
    lctx.stroke();
    lctx.fillStyle = '#ffffff';
    lctx.font = 'bold 26px Arial';
    lctx.fillText(`CME H\u0131z\u0131: ~${cmeSpeed} km/s`, 24, 40);
    lctx.fillStyle = '#ffaa00';
    lctx.font = '22px Arial';
    lctx.fillText(`Sarmal: ${helicity === 'CW' ? 'Saat Y\u00f6n\u00fcnde' : 'Ters Y\u00f6n'}`, 24, 75);
    lctx.fillStyle = threatScore >= 100 ? '#ff4444' : threatScore >= 50 ? '#ffaa00' : '#44ff88';
    lctx.font = 'bold 22px Arial';
    lctx.fillText(`Risk: ${riskLevel}  |  SSRI: ${threatScore}`, 24, 115);
    lctx.fillStyle = '#aaaaaa';
    lctx.font = '18px Arial';
    lctx.fillText(`Flare S\u0131n\u0131f\u0131: ${flareClass}`, 24, 155);

    const labelTexture = new THREE.CanvasTexture(labelCanvas);
    const labelMat = new THREE.SpriteMaterial({ map: labelTexture, transparent: true });
    const labelSprite = new THREE.Sprite(labelMat);
    labelSprite.scale.set(120, 30, 1);
    labelSprite.position.set(-300, 100, 0);
    group.add(labelSprite);

    scene.add(group);
    solarGroupRef.current = group;

    // ---- ANIMATION LOOP ----
    const speed = Math.max(0.001, cmeSpeed / 200000); // normalized speed
    let clock = 0;

    const animate = () => {
      clock += speed;

      // Move particles along spiral
      for (let i = 0; i < particles.length; i++) {
        let t = (particleOffsets[i] + clock) % 1;
        const pos = spiralCurve.getPoint(t);
        particles[i].position.copy(pos);
        // Fade near endpoints
        const fade = Math.sin(t * Math.PI);
        (particles[i].material as THREE.MeshBasicMaterial).opacity = fade * 0.9;
      }

      // Gentle sun glow pulse
      glowMat.opacity = 0.12 + Math.sin(clock * 20) * 0.04;

      animFrameRef.current = requestAnimationFrame(animate);
    };
    animate();

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (solarGroupRef.current && scene) {
        scene.remove(solarGroupRef.current);
        solarGroupRef.current.traverse((obj: any) => {
          if (obj.geometry) obj.geometry.dispose();
          if (obj.material) {
            if (obj.material.map) obj.material.map.dispose();
            obj.material.dispose();
          }
        });
        solarGroupRef.current = null;
      }
    };
  }, [showSolarSim, cmeSpeed, helicity, flareClass, riskLevel, threatScore, currentHour]);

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
