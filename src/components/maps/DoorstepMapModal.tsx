"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  Building2,
  CheckCircle2,
  Clock,
  Compass,
  MapPin,
  Navigation,
  Search,
  Store,
  X,
} from "lucide-react";
import * as maplibregl from "maplibre-gl";
import { useApp } from "@/components/providers/AppProvider";
import { BENGALURU_LANDMARKS, buildDeliveryZoneCirclePolygon, type BengaluruPlaceSuggestion } from "@/lib/geo";
import { t } from "@/lib/i18n";
import type { DeliveryZoneResult, Restaurant } from "@/lib/types";

export function DoorstepMapModal({ restaurants }: { restaurants: Restaurant[] }) {
  const {
    user,
    locale,
    confirmedPin,
    setConfirmedPin,
    deliveryZones,
    checkDoorDelivery,
    isDoorMapOpen,
    setIsDoorMapOpen,
    refreshSession,
    showToast,
  } = useApp();

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const pinMarkerRef = useRef<maplibregl.Marker | null>(null);

  const [lat, setLat] = useState(confirmedPin.lat);
  const [lng, setLng] = useState(confirmedPin.lng);
  const [line1, setLine1] = useState(confirmedPin.line1);
  const [area, setArea] = useState(confirmedPin.area);
  const [pincode, setPincode] = useState(confirmedPin.pincode);
  const [gateName, setGateName] = useState(confirmedPin.gateName);
  const [landmark, setLandmark] = useState(confirmedPin.landmark);
  const [saveAsAddress, setSaveAsAddress] = useState(true);

  const [searchText, setSearchText] = useState("");
  const [suggestions, setSuggestions] = useState<BengaluruPlaceSuggestion[]>(BENGALURU_LANDMARKS.slice(0, 6));
  const [checking, setChecking] = useState(false);
  const [zoneResults, setZoneResults] = useState<DeliveryZoneResult[]>(() => Object.values(deliveryZones));
  const [geoProvider, setGeoProvider] = useState("bengaluru_curated");

  useEffect(() => {
    if (!isDoorMapOpen) return;
    setLat(confirmedPin.lat);
    setLng(confirmedPin.lng);
    setLine1(confirmedPin.line1);
    setArea(confirmedPin.area);
    setPincode(confirmedPin.pincode);
    setGateName(confirmedPin.gateName);
    setLandmark(confirmedPin.landmark);
  }, [isDoorMapOpen, confirmedPin]);

  // Live address autocomplete (Geoapify when configured + OSM Nominatim & curated Bengaluru apartments/tech parks)
  useEffect(() => {
    if (!isDoorMapOpen) return;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/geo?action=autocomplete&q=${encodeURIComponent(searchText)}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const d = await res.json();
          if (Array.isArray(d.results)) setSuggestions(d.results);
          if (d.provider) setGeoProvider(d.provider);
        }
      } catch {
        // ignore transient network errors
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchText, isDoorMapOpen]);

  const runServerZoneCheck = useCallback(
    async (targetLat: number, targetLng: number, autoFillAddress = false) => {
      setChecking(true);
      try {
        const res = await fetch("/api/geo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lat: targetLat, lng: targetLng }),
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.results)) setZoneResults(data.results);
          if (autoFillAddress && data.addressSummary) {
            setLine1(data.addressSummary.line1 || "");
            setArea(data.addressSummary.area || "Bengaluru");
            setPincode(data.addressSummary.pincode || "560038");
            if (!landmark && data.addressSummary.nearestLandmark) {
              setLandmark(`Near ${data.addressSummary.nearestLandmark}`);
            }
          }
        }
      } finally {
        setChecking(false);
      }
    },
    [landmark]
  );

  // Initialize interactive MapLibre GL + OpenFreeMap vector map
  useEffect(() => {
    if (!isDoorMapOpen || !mapContainerRef.current) return;

    maplibregl.setWorkerUrl("/maplibre-gl-worker.js");
    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: "https://tiles.openfreemap.org/styles/liberty",
      center: [lng, lat],
      zoom: 12.2,
      attributionControl: false,
    });
    map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

    map.on("load", () => {
      // Render kitchen delivery zone boundary circles on the map
      const features = restaurants
        .filter((r) => r.status === "approved")
        .map((r) => {
          const feat = buildDeliveryZoneCirclePolygon(r.lat, r.lng, r.deliveryRadiusKm || 6);
          return {
            ...feat,
            properties: {
              id: r.id,
              name: r.name,
              isOpen: r.isOpen,
            },
          };
        });

      map.addSource("kitchen-zones", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features,
        } as GeoJSON.FeatureCollection,
      });

      map.addLayer({
        id: "kitchen-zones-fill",
        type: "fill",
        source: "kitchen-zones",
        paint: {
          "fill-color": "#FF5A36",
          "fill-opacity": 0.045,
        },
      });

      map.addLayer({
        id: "kitchen-zones-outline",
        type: "line",
        source: "kitchen-zones",
        paint: {
          "line-color": "#FF5A36",
          "line-width": 1.25,
          "line-dasharray": [3, 2],
          "line-opacity": 0.45,
        },
      });
    });

    // Add Kitchen Pins
    for (const rest of restaurants.filter((r) => r.status === "approved")) {
      const el = document.createElement("div");
      el.className = "flex items-center justify-center rounded-full border-2 border-white shadow-md cursor-pointer";
      el.style.width = "26px";
      el.style.height = "26px";
      el.style.background = rest.isOpen ? "#FF5A36" : "#64748B";
      el.title = `${rest.name} (${rest.area})`;
      el.innerHTML = `<span style="color:white;font-size:11px;font-weight:800;">🍳</span>`;

      new maplibregl.Marker({ element: el })
        .setLngLat([rest.lng, rest.lat])
        .setPopup(
          new maplibregl.Popup({ offset: 14 }).setHTML(
            `<div style="font-family:sans-serif;font-size:12px;color:#0f172a;">
              <strong>${rest.name}</strong><br/>
              <span>${rest.area} • Up to ${rest.deliveryRadiusKm} km</span><br/>
              <span style="color:${rest.isOpen ? "#059669" : "#e11d48"};font-weight:700;">
                ${rest.isOpen ? "Open Now" : `Closed (${rest.nextOpenAt || "Check menu"})`}
              </span>
            </div>`
          )
        )
        .addTo(map);
    }

    // Add Draggable Customer Doorstep Pin
    const marker = new maplibregl.Marker({ color: "#10B981", draggable: true })
      .setLngLat([lng, lat])
      .addTo(map);

    marker.on("dragend", () => {
      const pos = marker.getLngLat();
      setLat(Number(pos.lat.toFixed(5)));
      setLng(Number(pos.lng.toFixed(5)));
      void runServerZoneCheck(pos.lat, pos.lng, true);
    });

    map.on("click", (e: maplibregl.MapMouseEvent) => {
      marker.setLngLat([e.lngLat.lng, e.lngLat.lat]);
      setLat(Number(e.lngLat.lat.toFixed(5)));
      setLng(Number(e.lngLat.lng.toFixed(5)));
      void runServerZoneCheck(e.lngLat.lat, e.lngLat.lng, true);
    });

    mapRef.current = map;
    pinMarkerRef.current = marker;

    return () => {
      map.remove();
      mapRef.current = null;
      pinMarkerRef.current = null;
    };
    // Intentionally initialize map when modal opens or restaurant list resolves
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDoorMapOpen, restaurants.length]);

  const handleSelectSuggestion = (place: BengaluruPlaceSuggestion) => {
    setLat(place.lat);
    setLng(place.lng);
    setLine1(place.title);
    setArea(place.area);
    setPincode(place.pincode);
    if (place.category === "apartment" || place.category === "tech_park") {
      setLandmark(`Near ${place.title}`);
    }
    if (pinMarkerRef.current && mapRef.current) {
      pinMarkerRef.current.setLngLat([place.lng, place.lat]);
      mapRef.current.flyTo({ center: [place.lng, place.lat], zoom: 13.5, speed: 1.4 });
    }
    void runServerZoneCheck(place.lat, place.lng, false);
  };

  const handleConfirmPin = async () => {
    const cleanLine = line1.trim() || `${area}, Bengaluru`;
    const nextPin = {
      lat,
      lng,
      line1: cleanLine,
      area: area || "Bengaluru",
      pincode: pincode || "560038",
      gateName: gateName.trim(),
      landmark: landmark.trim(),
      confirmed: true,
    };
    setConfirmedPin(nextPin);
    await checkDoorDelivery(lat, lng);

    if (user && saveAsAddress) {
      await fetch("/api/addresses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: gateName.trim() ? `${area} (${gateName.trim()})` : area || "Pinned Door",
          line1: cleanLine,
          landmark: landmark.trim(),
          gateName: gateName.trim(),
          city: "Bengaluru",
          pincode: pincode || "560038",
          lat,
          lng,
          pinConfirmed: true,
          isDefault: true,
        }),
      }).catch(() => null);
      await refreshSession();
    }

    showToast(`Pin confirmed in ${area}! Showing eligible kitchens & routes.`, "success");
    setIsDoorMapOpen(false);
  };

  const deliverableKitchens = useMemo(
    () => zoneResults.filter((z) => z.deliverable).sort((a, b) => a.distanceKm - b.distanceKm),
    [zoneResults]
  );
  const pickupOnlyKitchens = useMemo(
    () => zoneResults.filter((z) => !z.deliverable).sort((a, b) => a.distanceKm - b.distanceKm),
    [zoneResults]
  );

  return (
    <AnimatePresence>
      {isDoorMapOpen ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setIsDoorMapOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm sm:p-5"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: "spring", stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <div>
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                    <Compass className="h-4 w-4" />
                  </span>
                  <h2 className="text-base font-black text-slate-900 sm:text-lg dark:text-white">
                    {t(locale, "canKitchenDeliver")}
                  </h2>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t(locale, "confirmPinTitle")} • OpenFreeMap + MapLibre GL ({geoProvider.replace(/_/g, " ")})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDoorMapOpen(false)}
                className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body Grid */}
            <div className="grid flex-1 overflow-y-auto lg:grid-cols-12">
              {/* Left: MapLibre Vector Map + Search Bar */}
              <div className="relative flex flex-col border-b border-slate-100 lg:col-span-7 lg:border-b-0 lg:border-r dark:border-slate-800">
                <div className="space-y-2 border-b border-slate-100 p-3.5 dark:border-slate-800">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#FF5A36]" />
                    <input
                      type="text"
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                      placeholder={t(locale, "searchPlacePlaceholder")}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-xs font-semibold text-slate-900 outline-none focus:border-[#FF5A36] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
                    {suggestions.slice(0, 6).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => handleSelectSuggestion(s)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 transition hover:border-[#FF5A36] hover:text-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <Building2 className="h-3 w-3 text-[#FF5A36]" />
                        {s.title}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="relative h-72 w-full sm:h-96 lg:h-full lg:min-h-[390px]">
                  <div ref={mapContainerRef} className="h-full w-full" />
                  <div className="pointer-events-none absolute left-3 top-3 rounded-xl bg-white/95 px-3 py-1.5 text-[11px] font-bold text-slate-800 shadow-md backdrop-blur dark:bg-slate-900/95 dark:text-slate-100">
                    Drag green pin or click map • {lat.toFixed(4)}, {lng.toFixed(4)}
                  </div>
                </div>
              </div>

              {/* Right: Gate / Landmark Confirmation + Kitchen Delivery Check Results */}
              <div className="flex flex-col justify-between space-y-4 p-4 sm:p-5 lg:col-span-5">
                <div className="space-y-3">
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2.5 dark:border-slate-800 dark:bg-slate-800/60">
                    <div>
                      <label className="mb-1 block text-[11px] font-extrabold uppercase text-slate-500 dark:text-slate-400">
                        Street / Apartment / Tower
                      </label>
                      <input
                        type="text"
                        value={line1}
                        onChange={(e) => setLine1(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-extrabold text-slate-600 dark:text-slate-300">
                          {t(locale, "gateLabel")}
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Gate 2 / Tower B"
                          value={gateName}
                          onChange={(e) => setGateName(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-extrabold text-slate-600 dark:text-slate-300">
                          Pincode
                        </label>
                        <input
                          type="text"
                          value={pincode}
                          onChange={(e) => setPincode(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-extrabold text-slate-600 dark:text-slate-300">
                        {t(locale, "landmarkLabel")}
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Opposite Metro Pillar 84"
                        value={landmark}
                        onChange={(e) => setLandmark(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>

                    {user ? (
                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={saveAsAddress}
                          onChange={(e) => setSaveAsAddress(e.target.checked)}
                          className="h-3.5 w-3.5 accent-[#FF5A36]"
                        />
                        Save pin as default address in my account
                      </label>
                    ) : null}
                  </div>

                  {/* Server-side delivery zone check output */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Zone Eligibility ({deliverableKitchens.length} Deliver Here)
                      </h3>
                      {checking ? (
                        <span className="text-[11px] font-bold text-[#FF5A36]">Checking routes...</span>
                      ) : null}
                    </div>

                    <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                      {deliverableKitchens.map((z) => (
                        <Link
                          key={z.restaurantId}
                          href={`/restaurants/${z.restaurantSlug}`}
                          onClick={() => setIsDoorMapOpen(false)}
                          className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs transition hover:border-emerald-400 dark:border-emerald-900 dark:bg-emerald-950/35"
                        >
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 truncate font-extrabold text-slate-900 dark:text-white">
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                              {z.restaurantName}
                            </p>
                            <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
                              {z.estRoadKm} km road • ~{z.estTravelMins} mins{" "}
                              {!z.isOpen ? `• Closed (${z.nextOpenAt || "Check menu"})` : ""}
                            </p>
                          </div>
                          <Navigation className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        </Link>
                      ))}

                      {pickupOnlyKitchens.map((z) => (
                        <Link
                          key={z.restaurantId}
                          href={`/restaurants/${z.restaurantSlug}`}
                          onClick={() => setIsDoorMapOpen(false)}
                          className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs transition hover:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800"
                        >
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 truncate font-bold text-slate-800 dark:text-slate-200">
                              <Store className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                              {z.restaurantName}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {z.distanceKm} km away (Max {z.deliveryRadiusKm} km) •{" "}
                              <span className="font-bold text-[#FF5A36]">
                                {z.supportsPickup ? "Self Pickup Ready" : "Out of zone"}
                              </span>
                            </p>
                          </div>
                          <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleConfirmPin()}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#FF5A36] py-3.5 text-sm font-extrabold text-white shadow-lg shadow-[#FF5A36]/25 transition hover:bg-[#E64827]"
                >
                  <MapPin className="h-4 w-4" />
                  {t(locale, "confirmPinBtn")}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
