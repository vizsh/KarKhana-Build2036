"use client";

import * as THREE from "three";

/* Procedural textures (no network). Generated once per session. */

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

let concreteTex: THREE.Texture | null = null;
export function concrete() {
  if (concreteTex) return concreteTex;
  concreteTex = canvasTexture(
    512,
    512,
    (g) => {
      g.fillStyle = "#8d8b85";
      g.fillRect(0, 0, 512, 512);
      const img = g.getImageData(0, 0, 512, 512);
      let s = 12345;
      const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < img.data.length; i += 4) {
        const n = (r() - 0.5) * 22;
        img.data[i] += n;
        img.data[i + 1] += n;
        img.data[i + 2] += n - 1;
      }
      g.putImageData(img, 0, 0);
      // trowel blotches
      for (let i = 0; i < 90; i++) {
        g.fillStyle = `rgba(${r() > 0.5 ? "60,58,55" : "160,158,150"},${0.03 + r() * 0.05})`;
        g.beginPath();
        g.ellipse(r() * 512, r() * 512, 10 + r() * 60, 8 + r() * 40, r() * 3, 0, Math.PI * 2);
        g.fill();
      }
      // saw-cut control joints
      g.strokeStyle = "rgba(40,40,38,0.55)";
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(0, 1);
      g.lineTo(512, 1);
      g.moveTo(1, 0);
      g.lineTo(1, 512);
      g.stroke();
    },
    [6, 4],
  );
  return concreteTex;
}

let screwTex: THREE.Texture | null = null;
/** Helical thread pattern for the ball screw. */
export function threadTexture() {
  if (screwTex) return screwTex;
  screwTex = canvasTexture(
    256,
    64,
    (g) => {
      const grd = g.createLinearGradient(0, 0, 0, 64);
      grd.addColorStop(0, "#9da3a6");
      grd.addColorStop(0.5, "#e2e5e6");
      grd.addColorStop(1, "#7d8386");
      g.fillStyle = grd;
      g.fillRect(0, 0, 256, 64);
      g.strokeStyle = "rgba(30,32,34,0.75)";
      g.lineWidth = 7;
      for (let x = -64; x < 320; x += 22) {
        g.beginPath();
        g.moveTo(x, 64);
        g.lineTo(x + 32, 0);
        g.stroke();
      }
    },
    [14, 1],
  );
  return screwTex;
}

let brushedTex: THREE.Texture | null = null;
export function brushed() {
  if (brushedTex) return brushedTex;
  brushedTex = canvasTexture(
    256,
    256,
    (g) => {
      g.fillStyle = "#b9b7ae";
      g.fillRect(0, 0, 256, 256);
      let s = 99;
      const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      for (let y = 0; y < 256; y++) {
        g.fillStyle = `rgba(${r() > 0.5 ? 255 : 0},${r() > 0.5 ? 255 : 0},${r() > 0.5 ? 255 : 0},${0.03 + r() * 0.04})`;
        g.fillRect(0, y, 256, 1);
      }
    },
    [2, 2],
  );
  return brushedTex;
}

export const PAL = {
  machinePaint: "#b8b5aa",
  machineDark: "#3d4244",
  accentPanel: "#5f7564",
  castIron: "#4d5254",
  steel: "#9aa0a3",
  chrome: "#d9dcdc",
  rubber: "#1d1f20",
  brass: "#b99b70",
  glass: "#5d7275",
  signal: "#b9d0cb",
  ok: "#9aae90",
  inspect: "#db8d69",
  stop: "#c46b5a",
};

/** Thermal colour ramp, 25 °C to 85 °C. */
export function thermalColor(tempC: number) {
  const t = Math.max(0, Math.min(1, (tempC - 25) / 60));
  const stops: [number, THREE.Color][] = [
    [0, new THREE.Color("#2b3b52")],
    [0.35, new THREE.Color("#4f7a86")],
    [0.6, new THREE.Color("#c9b46a")],
    [0.8, new THREE.Color("#db8d69")],
    [1, new THREE.Color("#c4473a")],
  ];
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const [a, ca] = stops[i - 1];
      const [b, cb] = stops[i];
      return ca.clone().lerp(cb, (t - a) / (b - a));
    }
  }
  return stops[stops.length - 1][1].clone();
}
