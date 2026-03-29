"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import * as THREE from "three";
import Globe from "react-globe.gl";

interface GlobeComponentProps {
  center: [number, number];
  activeLayer: "none" | "aurora" | "sep" | "gic";
  simulatedKp: number;
  showSolarSim?: boolean;
  cmeSpeed?: number;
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

const CANVAS_W = 2048;
const CANVAS_H = 1024;
function createHeatmapPalette(): Uint8ClampedArray {
  const palette = new Uint8ClampedArray(256 * 4);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let r: number, g: number, b: number, a: number;

    if (t < 0.05) {
      r = 0; g = 0; b = 0; a = 0;
    } else if (t < 0.25) {
      const s = (t - 0.05) / 0.20;
      r = 0;
      g = Math.round(s * 130);
      b = Math.round(80 + s * 175);
      a = Math.round(40 + s * 80);
    } else if (t < 0.45) {
      const s = (t - 0.25) / 0.20;
      r = 0;
      g = Math.round(130 + s * 125);
      b = Math.round(255 - s * 200);
      a = Math.round(120 + s * 40);
    } else if (t < 0.65) {
      const s = (t - 0.45) / 0.20;
      r = Math.round(s * 255);
      g = 255;
      b = Math.round(55 - s * 55);
      a = Math.round(160 + s * 30);
    } else if (t < 0.85) {
      const s = (t - 0.65) / 0.20;
      r = 255;
      g = Math.round(255 - s * 130);
      b = 0;
      a = Math.round(190 + s * 30);
    } else {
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
    const imageData = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);
    const pixels = imageData.data;
    const nPoleLat = 80, nPoleLng = -72;
    const sPoleLat = -80, sPoleLng = 108;

    const rad = Math.PI / 180;
    const nLatRad = nPoleLat * rad;
    const sLatRad = sPoleLat * rad;
    const baseRadius = 14 + kp * 1.5;
    const baseThickness = 4.0 + kp * 0.5;
    const solarLng = 180 - (currentHour * 15);
    const nightLng = (solarLng + 180) % 360;

    for (let y = 0; y < CANVAS_H; y++) {
      const lat = 90 - (y / CANVAS_H) * 180;
      const isNorth = lat > 0;
      if (Math.abs(lat) < 40) continue;

      const pLat = isNorth ? nPoleLat : sPoleLat;
      const pLng = isNorth ? nPoleLng : sPoleLng;
      const pLatRad = isNorth ? nLatRad : sLatRad;
      const latRad = lat * rad;
      const cosLatRad = Math.cos(latRad);
      const cosPLatRad = Math.cos(pLatRad);

      for (let x = 0; x < CANVAS_W; x++) {
        const lng = (x / CANVAS_W) * 360 - 180;
        const dLat = (pLat - lat) * rad;
        const dLng = (pLng - lng) * rad;
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          cosLatRad * cosPLatRad *
          Math.sin(dLng / 2) * Math.sin(dLng / 2);
        const angularDist = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) / rad;
        if (angularDist > 45) continue;
        let distToNight = Math.abs(lng - nightLng);
        if (distToNight > 180) distToNight = 360 - distToNight;
        const nightFactor = 1 - (distToNight / 180);
        const ringRadius = baseRadius + nightFactor * 5.0;
        const ringThickness = baseThickness + nightFactor * 2.5;
        const intensityMultiplier = 0.35 + nightFactor * 0.65;
        const noise = Math.sin(lng * 6 * rad) * 1.2 +
          Math.cos((lng * 12 + lat * 8) * rad) * 0.6;
        const effectiveDist = angularDist + noise;
        const distFromRing = Math.abs(effectiveDist - ringRadius);
        const intensity = Math.exp(-(distFromRing * distFromRing) / (ringThickness * ringThickness)) * 255 * intensityMultiplier;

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

  } else if (layer === "sep") {
    const imageData = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);
    const pixels = imageData.data;
    const nPoleLat = 80, nPoleLng = -72;
    const sPoleLat = -80, sPoleLng = 108;
    const rad = Math.PI / 180;
    const capRadius = 10 + kp * 2.0;
    const solarLng = 180 - (currentHour * 15);
    const nightLng = (solarLng + 180) % 360;
    
    for (let y = 0; y < CANVAS_H; y++) {
      const lat = 90 - (y / CANVAS_H) * 180;
      const isNorth = lat > 0;
      if (Math.abs(lat) < 15 && Math.abs(lat) > -15) continue; 
      
      const pLat = isNorth ? nPoleLat : sPoleLat;
      const pLng = isNorth ? nPoleLng : sPoleLng;
      const pLatRad = isNorth ? nPoleLat * rad : sPoleLat * rad;
      const latRad = lat * rad;
      const cosLatRad = Math.cos(latRad);
      const cosPLatRad = Math.cos(pLatRad);
      
      for (let x = 0; x < CANVAS_W; x++) {
        const lng = (x / CANVAS_W) * 360 - 180;
        const dLat = (pLat - lat) * rad;
        const dLng = (pLng - lng) * rad;
        const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
                  cosLatRad * cosPLatRad *
                  Math.sin(dLng/2) * Math.sin(dLng/2);
        const angularDist = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) / rad;
        let distToNight = Math.abs(lng - nightLng);
        if (distToNight > 180) distToNight = 360 - distToNight;
        const nightFactor = 1 - (distToNight / 180);
        const localCapRadius = capRadius + nightFactor * 4.0; 
        
        let intensity = 0;
        
        if (angularDist <= localCapRadius + 15) {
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
        const saaLat = -25, saaLng = -45;
        const dSaaLat = (saaLat - lat) * rad;
        const dSaaLng = (saaLng - lng) * rad;
        const aSaa = Math.sin(dSaaLat/2) * Math.sin(dSaaLat/2) + 
                     Math.cos(saaLat*rad) * cosLatRad * Math.sin(dSaaLng/2) * Math.sin(dSaaLng/2);
        const saaDist = 2 * Math.atan2(Math.sqrt(aSaa), Math.sqrt(1 - aSaa)) / rad;
        
        let saaIntensity = 0;
        const saaRadius = 15 + kp * 0.8;
        if (saaDist < saaRadius * 1.5) {
            saaIntensity = Math.exp(-(saaDist * saaDist) / (saaRadius * saaRadius * 0.35)) * 180 * (0.4 + kp/15);
        }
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
    const imageData = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);
    const pixels = imageData.data;
    const nPoleLat = 80, nPoleLng = -72;
    const sPoleLat = -80, sPoleLng = 108;

    const rad = Math.PI / 180;
    const nLatRad = nPoleLat * rad;
    const sLatRad = sPoleLat * rad;
    const riskCenterRadius = 15 + kp * 2.5;
    const riskThickness = 8.0 + kp * 1.5;
    const solarLng = 180 - (currentHour * 15);
    const nightLng = (solarLng + 180) % 360;

    for (let y = 0; y < CANVAS_H; y++) {
      const lat = 90 - (y / CANVAS_H) * 180;
      const isNorth = lat > 0;
      if (Math.abs(lat) < 20) continue; 
      
      const pLat = isNorth ? nPoleLat : sPoleLat;
      const pLng = isNorth ? nPoleLng : sPoleLng;
      const pLatRad = isNorth ? nLatRad : sLatRad;
      const latRad = lat * rad;
      const cosLatRad = Math.cos(latRad);
      const cosPLatRad = Math.cos(pLatRad);
      
      for (let x = 0; x < CANVAS_W; x++) {
        const lng = (x / CANVAS_W) * 360 - 180;
        const dLat = (pLat - lat) * rad;
        const dLng = (pLng - lng) * rad;
        const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
                  cosLatRad * cosPLatRad *
                  Math.sin(dLng/2) * Math.sin(dLng/2);
        const angularDist = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) / rad;
        if (angularDist < 5 || angularDist > riskCenterRadius + riskThickness * 2.5) continue;
        let distToNight = Math.abs(lng - nightLng);
        if (distToNight > 180) distToNight = 360 - distToNight;
        const nightFactor = 1 - (distToNight / 180);
        const localCenter = riskCenterRadius + nightFactor * 6.0; 
        const localThickness = riskThickness + nightFactor * 4.0;
        const crackle = Math.sin((lng * 12 + lat * 10) * rad) * 1.8 + Math.cos((lng * 8 - lat * 5) * rad);
        
        const effectiveDist = angularDist + crackle;
        const distFromCenter = Math.abs(effectiveDist - localCenter);
        let intensity = Math.exp(-(distFromCenter * distFromCenter) / (localThickness * localThickness * 0.45)) * 255;
        intensity *= Math.min(1.0, (0.4 + kp/12) * (0.6 + nightFactor * 0.6));

        if (intensity > 3) {
          const idx = (y * CANVAS_W + x) * 4;
          pixels[idx] = Math.max(pixels[idx], Math.min(255, intensity)); 
          pixels[idx + 1] = 0;
          pixels[idx + 2] = 0;
          pixels[idx + 3] = Math.max(pixels[idx + 3], 255);
        }
      }
    }
    ctx.putImageData(imageData, 0, 0);
  }
  const palette = createHeatmapPalette();
  const finalImageData = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);
  const finalPixels = finalImageData.data;
  const intensityData = new Uint8Array(CANVAS_W * CANVAS_H);

  for (let i = 0; i < finalPixels.length; i += 4) {
    const intensity = finalPixels[i];
    intensityData[i / 4] = intensity;
    if (intensity === 0) {
      finalPixels[i + 3] = 0;
      continue;
    }
    
    const paletteIdx = intensity * 4;

    finalPixels[i + 0] = palette[paletteIdx + 0];
    finalPixels[i + 1] = palette[paletteIdx + 1];
    finalPixels[i + 2] = palette[paletteIdx + 2];
    finalPixels[i + 3] = palette[paletteIdx + 3];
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
  const [markerData, setMarkerData] = useState<any[]>([]);
  const [ringData, setRingData] = useState<any[]>([]);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const update = () => {
      setDimensions({ width: window.innerWidth, height: window.innerHeight });
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  useEffect(() => {
    if (!globeRef.current) return;

    const globe = globeRef.current;
    globe.pointOfView(
      { lat: center[0], lng: center[1], altitude: 1.8 },
      1200
    );
    setMarkerData([
      {
        lat: center[0],
        lng: center[1],
        label: locationName || `${center[0].toFixed(2)}, ${center[1].toFixed(2)}`,
        color: "#0A84FF",
        size: 0.6,
      },
    ]);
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
  useEffect(() => {
    if (!globeRef.current || !labelRef.current) return;

    const interval = setInterval(() => {
      if (!globeRef.current || !labelRef.current || markerData.length === 0) return;

      const globe = globeRef.current;
      const coords = globe.getScreenCoords(center[0], center[1], 0.05);

      if (coords && coords.x !== undefined && coords.y !== undefined) {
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
    }, 50);

    return () => clearInterval(interval);
  }, [center, markerData]);
  const handleGlobeClick = useCallback(
    (coords: { lat: number; lng: number }) => {
      if (onGlobeClick && coords) {
        onGlobeClick(coords.lat, coords.lng);
      }
    },
    [onGlobeClick]
  );
  useEffect(() => {
    if (!globeRef.current) return;

    const globe = globeRef.current;
    const scene = globe.scene();
    if (!scene) return;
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
    const { canvas: heatmapCanvas, intensityData } = renderHeatmapCanvas(activeLayer, simulatedKp, currentHour);
    const texture = new THREE.CanvasTexture(heatmapCanvas);
    texture.needsUpdate = true;
    if (onHeatmapGenerated) {
       onHeatmapGenerated(intensityData);
    }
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
  useEffect(() => {
    if (!globeRef.current) return;
    const scene = globeRef.current.scene();
    if (!scene) return;
    const rad = Math.PI / 180;
    const solarLng = 180 - (currentHour * 15);
    const SUN_DIST = 600;
    const sunPos = new THREE.Vector3(
      SUN_DIST * Math.sin(solarLng * rad), 
      0, 
      SUN_DIST * Math.cos(solarLng * rad)
    );
    let sunLightFound = false;
    scene.children.forEach((c: any) => {
      if (c.type === 'AmbientLight') {
         c.intensity = 0.05;
      }
      if (c.type === 'DirectionalLight') {
         c.position.copy(sunPos);
         c.intensity = 2.5;
         sunLightFound = true;
      }
    });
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

    if (!scene.getObjectByName("EarthAxis")) {
      const axisHeight = 260; 
      const axisRadius = 0.65; // increased thickness slightly
      
      const axisGroup = new THREE.Group();
      axisGroup.name = "EarthAxis";
      
      const halfGeo = new THREE.CylinderGeometry(axisRadius, axisRadius, axisHeight / 2, 16);
      
      const northMat = new THREE.MeshBasicMaterial({ 
        color: 0xff3333, 
        transparent: true, 
        opacity: 0.8,
        blending: THREE.AdditiveBlending 
      });
      const southMat = new THREE.MeshBasicMaterial({ 
        color: 0x3388ff, 
        transparent: true, 
        opacity: 0.8,
        blending: THREE.AdditiveBlending 
      });
      
      const northMesh = new THREE.Mesh(halfGeo, northMat);
      northMesh.position.set(0, axisHeight / 4, 0);
      
      const southMesh = new THREE.Mesh(halfGeo, southMat);
      southMesh.position.set(0, -axisHeight / 4, 0);
      
      axisGroup.add(northMesh);
      axisGroup.add(southMesh);

      // Rotate axis to point to Magnetic Pole (Lat: 80, Lng: -72)
      // We use getCoords to respect the globe's internal rotation
      const globe = globeRef.current as any;
      const npPos = globe.getCoords(80, -72);
      const magVec = new THREE.Vector3(npPos.x, npPos.y, npPos.z).normalize();
      axisGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), magVec);

      scene.add(axisGroup);
    }

  }, [currentHour]);
  useEffect(() => {
    if (!globeRef.current) return;
    const globe = globeRef.current;
    const scene = globe.scene();
    if (!scene) return;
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
      globe.pointOfView({ altitude: prevAltitudeRef.current }, 1000);
      return;
    }
    const pov = globe.pointOfView();
    prevAltitudeRef.current = pov.altitude || 1.8;
    globe.pointOfView({ altitude: 5.5 }, 1200);

    const group = new THREE.Group();
    const rad = Math.PI / 180;
    const solarLng = 180 - (currentHour * 15);
    const SUN_DIST = 600;
    const SUN_POS = new THREE.Vector3(
      SUN_DIST * Math.sin(solarLng * rad), 
      0, 
      SUN_DIST * Math.cos(solarLng * rad)
    );
    const EARTH_POS = new THREE.Vector3(0, 0, 0);
    const sunGeo = new THREE.SphereGeometry(80, 64, 32);
    const sunMat = new THREE.MeshBasicMaterial({ color: 0xffaa00 });
    const sunMesh = new THREE.Mesh(sunGeo, sunMat);
    sunMesh.position.copy(SUN_POS);
    group.add(sunMesh);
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
    const spiralTurns = Math.max(1, 5 - (cmeSpeed / 400));
    const spiralAmplitude = 55;
    const spiralPoints: THREE.Vector3[] = [];
    const STEPS = 300;
    const direction = helicity === "CW" ? 1 : -1;

    for (let i = 0; i <= STEPS; i++) {
      const t = i / STEPS;
      const x = SUN_POS.x + (EARTH_POS.x - SUN_POS.x) * t;
      const angle = t * spiralTurns * Math.PI * 2 * direction;
      const decay = 1 - t * 0.4;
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
      particleOffsets.push(i / PARTICLE_COUNT);
      group.add(p);
    }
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
    const speed = Math.max(0.001, cmeSpeed / 200000);
    let clock = 0;

    const animate = () => {
      clock += speed;
      for (let i = 0; i < particles.length; i++) {
        let t = (particleOffsets[i] + clock) % 1;
        const pos = spiralCurve.getPoint(t);
        particles[i].position.copy(pos);
        const fade = Math.sin(t * Math.PI);
        (particles[i].material as THREE.MeshBasicMaterial).opacity = fade * 0.9;
      }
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
        globeImageUrl="//unpkg.com/three-globe/example/img/earth-blue-marble.jpg"
        bumpImageUrl="//unpkg.com/three-globe/example/img/earth-topology.png"
        backgroundImageUrl="//unpkg.com/three-globe/example/img/night-sky.png"
        atmosphereColor="#4facfe"
        atmosphereAltitude={0.2}
        showAtmosphere={true}
        animateIn={true}
        pointsData={markerData}
        pointLat="lat"
        pointLng="lng"
        pointColor="color"
        pointAltitude={0.01}
        pointRadius="size"
        ringsData={ringData}
        ringLat="lat"
        ringLng="lng"
        ringMaxRadius="maxR"
        ringPropagationSpeed="propagationSpeed"
        ringRepeatPeriod="repeatPeriod"
        ringColor="color"
        showGraticules={true}
        onGlobeClick={handleGlobeClick}
      />

      {}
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
