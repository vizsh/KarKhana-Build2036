"use client";

import { useMemo } from "react";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";

/* CC0 PBR texture sets from Poly Haven (see public/assets/ASSETS.json). */

const T = "/assets/textures";

function prep(ts: THREE.Texture[], repeat: [number, number], colorIdx = 0) {
  return ts.map((t, i) => {
    const c = t.clone();
    c.wrapS = c.wrapT = THREE.RepeatWrapping;
    c.repeat.set(repeat[0], repeat[1]);
    c.anisotropy = 8;
    c.colorSpace = i === colorIdx ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    c.needsUpdate = true;
    return c;
  });
}

export function useFloorTextures(repeat: [number, number] = [8, 8]) {
  const raw = useTexture([`${T}/concrete_floor_painted/diffuse.jpg`, `${T}/concrete_floor_painted/nor_gl.jpg`, `${T}/concrete_floor_painted/rough.jpg`]);
  return useMemo(() => {
    const [map, normalMap, roughnessMap] = prep(raw, repeat);
    return { map, normalMap, roughnessMap };
  }, [raw, repeat]);
}

export function useMetalPlate(repeat: [number, number] = [2, 2]) {
  const raw = useTexture([`${T}/metal_plate/diffuse.jpg`, `${T}/metal_plate/nor_gl.jpg`, `${T}/metal_plate/rough.jpg`, `${T}/metal_plate/metal.jpg`]);
  return useMemo(() => {
    const [map, normalMap, roughnessMap, metalnessMap] = prep(raw, repeat);
    return { map, normalMap, roughnessMap, metalnessMap };
  }, [raw, repeat]);
}

export function useCladding(repeat: [number, number] = [6, 1]) {
  const raw = useTexture([`${T}/box_profile_metal_sheet/diffuse.jpg`, `${T}/box_profile_metal_sheet/nor_gl.jpg`, `${T}/box_profile_metal_sheet/rough.jpg`]);
  return useMemo(() => {
    const [map, normalMap, roughnessMap] = prep(raw, repeat);
    return { map, normalMap, roughnessMap };
  }, [raw, repeat]);
}

/** Black and yellow hazard stripes, generated (no download). */
let hazard: THREE.CanvasTexture | null = null;
export function hazardTexture() {
  if (hazard || typeof document === "undefined") return hazard;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 32;
  const g = c.getContext("2d")!;
  g.fillStyle = "#e0b22a";
  g.fillRect(0, 0, 256, 32);
  g.fillStyle = "#16181a";
  for (let x = -32; x < 288; x += 32) {
    g.beginPath();
    g.moveTo(x, 32);
    g.lineTo(x + 16, 32);
    g.lineTo(x + 32, 0);
    g.lineTo(x + 16, 0);
    g.fill();
  }
  hazard = new THREE.CanvasTexture(c);
  hazard.colorSpace = THREE.SRGBColorSpace;
  hazard.wrapS = hazard.wrapT = THREE.RepeatWrapping;
  return hazard;
}

/** Monocrystalline PV cell sheet: 6 x 10 cells with busbars and fingers, generated. */
let pv: THREE.CanvasTexture | null = null;
export function pvCellTexture() {
  if (pv || typeof document === "undefined") return pv;
  const W = 600;
  const H = 1000;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  g.fillStyle = "#d9dde0"; // backsheet showing between cells
  g.fillRect(0, 0, W, H);
  const cw = W / 6;
  const ch = H / 10;
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 10; j++) {
      const x = i * cw + 3;
      const y = j * ch + 3;
      const grd = g.createLinearGradient(x, y, x + cw, y + ch);
      grd.addColorStop(0, "#14213a");
      grd.addColorStop(1, "#0b1424");
      g.fillStyle = grd;
      // cut corners of mono cells
      const k = 9;
      g.beginPath();
      g.moveTo(x + k, y);
      g.lineTo(x + cw - 6 - k, y);
      g.lineTo(x + cw - 6, y + k);
      g.lineTo(x + cw - 6, y + ch - 6 - k);
      g.lineTo(x + cw - 6 - k, y + ch - 6);
      g.lineTo(x + k, y + ch - 6);
      g.lineTo(x, y + ch - 6 - k);
      g.lineTo(x, y + k);
      g.closePath();
      g.fill();
      g.strokeStyle = "rgba(200,210,220,0.18)";
      g.lineWidth = 0.6;
      for (let f = 1; f < 18; f++) {
        g.beginPath();
        g.moveTo(x, y + (f * (ch - 6)) / 18);
        g.lineTo(x + cw - 6, y + (f * (ch - 6)) / 18);
        g.stroke();
      }
      g.strokeStyle = "rgba(220,225,230,0.75)";
      g.lineWidth = 2;
      for (let b = 1; b <= 3; b++) {
        g.beginPath();
        g.moveTo(x + (b * (cw - 6)) / 4, y);
        g.lineTo(x + (b * (cw - 6)) / 4, y + ch - 6);
        g.stroke();
      }
    }
  pv = new THREE.CanvasTexture(c);
  pv.colorSpace = THREE.SRGBColorSpace;
  pv.anisotropy = 8;
  return pv;
}
