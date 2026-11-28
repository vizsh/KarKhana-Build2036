"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import type { Map as MLMap, GeoJSONSource, MapLayerMouseEvent, MapMouseEvent } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

/*
  MapLibre GL stage for the Growth Lab. Base map: OpenFreeMap (OpenStreetMap data, no key).
  Our own layers: OSM buildings extruded, ground shadows from the sun, the selected roof,
  panels, and drawing overlays. Lighting follows the computed sun position.
*/

export type FC = GeoJSON.FeatureCollection;

export type SolarMapHandle = {
  flyTo: (lng: number, lat: number, zoom?: number) => void;
};

const STYLE = "https://tiles.openfreemap.org/styles/liberty";

export const SolarMap = forwardRef<
  SolarMapHandle,
  {
    center: [number, number];
    buildings: FC;
    shadows: FC;
    panels: FC;
    selection: FC;
    drawing: FC;
    sun: { azimuth: number; altitude: number };
    onBuildingClick: (id: number | string, lngLat: [number, number]) => void;
    onMapClick: (lngLat: [number, number]) => void;
    drawMode: boolean;
    onReady?: () => void;
    onError?: (msg: string) => void;
  }
>(function SolarMap(p, ref) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const ready = useRef(false);
  const cb = useRef(p);
  cb.current = p;

  useImperativeHandle(ref, () => ({
    flyTo: (lng, lat, zoom = 17) => map.current?.flyTo({ center: [lng, lat], zoom, pitch: 55, bearing: -20, speed: 0.9 }),
  }));

  useEffect(() => {
    if (!el.current) return;
    // the worker is served as a static module (bundlers cannot resolve MapLibre's worker URL)
    maplibregl.setWorkerUrl("/vendor/maplibre-gl-worker-6.20.0.mjs");
    const m = new maplibregl.Map({
      container: el.current,
      style: STYLE,
      center: cb.current.center,
      zoom: 16.4,
      pitch: 55,
      bearing: -20,
      maxPitch: 75,
      attributionControl: { compact: true },
    });
    map.current = m;
    m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");
    m.on("error", (e: { error?: { message?: string } }) => cb.current.onError?.(String(e.error?.message ?? "Map error")));
    m.on("load", () => {
      // hide the base style's own buildings; ours carry the analysis
      for (const l of m.getStyle().layers ?? []) if (l.id.includes("building")) m.setLayoutProperty(l.id, "visibility", "none");
      const empty: FC = { type: "FeatureCollection", features: [] };
      m.addSource("shadows", { type: "geojson", data: empty });
      m.addSource("bld", { type: "geojson", data: cb.current.buildings });
      m.addSource("sel", { type: "geojson", data: empty });
      m.addSource("panels", { type: "geojson", data: empty });
      m.addSource("draw", { type: "geojson", data: empty });
      m.addLayer({ id: "shadows", type: "fill", source: "shadows", paint: { "fill-color": "#0f1213", "fill-opacity": 0.42 } });
      m.addLayer({
        id: "bld",
        type: "fill-extrusion",
        source: "bld",
        paint: {
          "fill-extrusion-color": ["case", ["boolean", ["feature-state", "hover"], false], "#d6d2c4", "#b8b4a8"],
          "fill-extrusion-height": ["coalesce", ["get", "h"], 8],
          "fill-extrusion-opacity": 0.92,
          "fill-extrusion-vertical-gradient": true,
        },
      });
      m.addLayer({ id: "sel", type: "fill-extrusion", source: "sel", paint: { "fill-extrusion-color": "#9aae90", "fill-extrusion-height": ["+", ["get", "h"], 0.15], "fill-extrusion-base": ["get", "h"], "fill-extrusion-opacity": 0.95 } });
      m.addLayer({ id: "panels", type: "fill-extrusion", source: "panels", paint: { "fill-extrusion-color": ["case", ["boolean", ["get", "shaded"], false], "#5a4a3c", "#243746"], "fill-extrusion-height": ["+", ["get", "h"], 0.55], "fill-extrusion-base": ["+", ["get", "h"], 0.2], "fill-extrusion-opacity": 1 } });
      m.addLayer({ id: "draw-fill", type: "fill", source: "draw", filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": ["case", ["==", ["get", "kind"], "exclude"], "#c46b5a", "#b9d0cb"], "fill-opacity": 0.25 } });
      m.addLayer({ id: "draw-line", type: "line", source: "draw", paint: { "line-color": ["case", ["==", ["get", "kind"], "exclude"], "#c46b5a", "#b9d0cb"], "line-width": 2 } });
      m.addLayer({ id: "draw-pts", type: "circle", source: "draw", filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": 4, "circle-color": "#e5e1d4", "circle-stroke-color": "#181b1c", "circle-stroke-width": 1 } });

      let hovered: string | number | null = null;
      m.on("mousemove", "bld", (e: MapLayerMouseEvent) => {
        const f = e.features?.[0];
        if (!f) return;
        if (hovered !== null) m.setFeatureState({ source: "bld", id: hovered }, { hover: false });
        hovered = f.id ?? null;
        if (hovered !== null) m.setFeatureState({ source: "bld", id: hovered }, { hover: true });
        m.getCanvas().style.cursor = cb.current.drawMode ? "crosshair" : "pointer";
      });
      m.on("mouseleave", "bld", () => {
        if (hovered !== null) m.setFeatureState({ source: "bld", id: hovered }, { hover: false });
        hovered = null;
        m.getCanvas().style.cursor = cb.current.drawMode ? "crosshair" : "";
      });
      m.on("click", (e: MapMouseEvent) => {
        if (cb.current.drawMode) {
          cb.current.onMapClick([e.lngLat.lng, e.lngLat.lat]);
          return;
        }
        const f = m.queryRenderedFeatures(e.point, { layers: ["bld"] })[0];
        if (f && f.id != null) cb.current.onBuildingClick(f.id, [e.lngLat.lng, e.lngLat.lat]);
      });
      ready.current = true;
      cb.current.onReady?.();
      sync();
    });
    return () => {
      ready.current = false;
      m.remove();
      map.current = null;
    };
  }, []);

  const sync = () => {
    const m = map.current;
    if (!m || !ready.current) return;
    (m.getSource("bld") as GeoJSONSource | undefined)?.setData(cb.current.buildings);
    (m.getSource("shadows") as GeoJSONSource | undefined)?.setData(cb.current.shadows);
    (m.getSource("sel") as GeoJSONSource | undefined)?.setData(cb.current.selection);
    (m.getSource("panels") as GeoJSONSource | undefined)?.setData(cb.current.panels);
    (m.getSource("draw") as GeoJSONSource | undefined)?.setData(cb.current.drawing);
    const { azimuth, altitude } = cb.current.sun;
    const up = Math.max(0, altitude);
    m.setLight({
      anchor: "map",
      position: [1.5, azimuth, Math.max(5, 90 - up)],
      color: up < 12 ? "#ffcf9e" : "#fff6e6",
      intensity: up <= 0 ? 0.15 : 0.25 + 0.5 * Math.sin((up * Math.PI) / 180),
    });
  };

  useEffect(sync, [p.buildings, p.shadows, p.selection, p.panels, p.drawing, p.sun]);
  useEffect(() => {
    const c = map.current?.getCanvas();
    if (c) c.style.cursor = p.drawMode ? "crosshair" : "";
  }, [p.drawMode]);

  return <div ref={el} className="h-full w-full" aria-label="Map of the factory area with 3D buildings" />;
});
