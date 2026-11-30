"use client";

import React, { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";

export function LiveRouteMap({
  kitchenLat,
  kitchenLng,
  kitchenLabel,
  dropLat,
  dropLng,
  dropLabel,
  riderLat,
  riderLng,
  riderLabel,
  showRider,
  routeCoords,
  heightClass = "h-64",
}: {
  kitchenLat: number;
  kitchenLng: number;
  kitchenLabel: string;
  dropLat: number;
  dropLng: number;
  dropLabel: string;
  riderLat?: number | null;
  riderLng?: number | null;
  riderLabel?: string;
  showRider?: boolean;
  routeCoords?: Array<[number, number]>;
  heightClass?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const riderMarkerRef = useRef<maplibregl.Marker | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    maplibregl.setWorkerUrl("/maplibre-gl-worker.js");
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: "https://tiles.openfreemap.org/styles/liberty",
      center: [(kitchenLng + dropLng) / 2, (kitchenLat + dropLat) / 2],
      zoom: 12.6,
      attributionControl: false,
    });

    map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

    const kEl = document.createElement("div");
    kEl.className = "flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-[#FF5A36] text-xs text-white shadow-lg";
    kEl.textContent = "🍳";
    kEl.title = kitchenLabel;
    new maplibregl.Marker({ element: kEl }).setLngLat([kitchenLng, kitchenLat]).addTo(map);

    const dEl = document.createElement("div");
    dEl.className = "flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-emerald-600 text-xs text-white shadow-lg";
    dEl.textContent = "📍";
    dEl.title = dropLabel;
    new maplibregl.Marker({ element: dEl }).setLngLat([dropLng, dropLat]).addTo(map);

    map.on("load", () => {
      const lineCoords =
        routeCoords && routeCoords.length >= 2
          ? routeCoords
          : [
              [kitchenLng, kitchenLat],
              [dropLng, dropLat],
            ];
      map.addSource("active-route", {
        type: "geojson",
        data: {
          type: "Feature",
          properties: {},
          geometry: {
            type: "LineString",
            coordinates: lineCoords,
          },
        },
      });
      map.addLayer({
        id: "active-route-line",
        type: "line",
        source: "active-route",
        paint: {
          "line-color": "#10B981",
          "line-width": 4,
          "line-dasharray": [2, 1],
        },
      });

      const bounds = new maplibregl.LngLatBounds();
      bounds.extend([kitchenLng, kitchenLat]);
      bounds.extend([dropLng, dropLat]);
      if (showRider && riderLat && riderLng) bounds.extend([riderLng, riderLat]);
      map.fitBounds(bounds, { padding: 48, maxZoom: 14.2 });
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      riderMarkerRef.current = null;
    };
    // Initialize map per order endpoints
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kitchenLat, kitchenLng, dropLat, dropLng]);

  // Update rider GPS marker smoothly whenever rider coordinates update
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!showRider || riderLat === null || riderLng === null || riderLat === undefined || riderLng === undefined) {
      if (riderMarkerRef.current) {
        riderMarkerRef.current.remove();
        riderMarkerRef.current = null;
      }
      return;
    }

    if (!riderMarkerRef.current) {
      const rEl = document.createElement("div");
      rEl.className =
        "flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-slate-900 text-sm text-white shadow-xl ring-4 ring-emerald-400/50";
      rEl.textContent = "🛵";
      rEl.title = riderLabel || "Rider Live GPS";
      riderMarkerRef.current = new maplibregl.Marker({ element: rEl })
        .setLngLat([riderLng, riderLat])
        .addTo(map);
    } else {
      riderMarkerRef.current.setLngLat([riderLng, riderLat]);
    }
  }, [showRider, riderLat, riderLng, riderLabel]);

  return <div ref={containerRef} className={`w-full overflow-hidden ${heightClass}`} />;
}
