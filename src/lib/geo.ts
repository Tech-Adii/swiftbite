import type { DeliveryZoneResult, Restaurant } from "./types";

export interface BengaluruPlaceSuggestion {
  id: string;
  title: string;
  subtitle: string;
  area: string;
  pincode: string;
  lat: number;
  lng: number;
  category: "apartment" | "tech_park" | "landmark" | "geocoded";
  provider: "bengaluru_curated" | "geoapify" | "nominatim";
}

export const BENGALURU_CENTER = { lat: 12.9716, lng: 77.5946 };

export const BENGALURU_LANDMARKS: BengaluruPlaceSuggestion[] = [
  {
    id: "bl_indiranagar_metro",
    title: "Indiranagar Metro Station & 100ft Rd",
    subtitle: "CMH Road, Indiranagar, Bengaluru",
    area: "Indiranagar",
    pincode: "560038",
    lat: 12.9784,
    lng: 77.6408,
    category: "landmark",
    provider: "bengaluru_curated",
  },
  {
    id: "bl_embassy_golflinks",
    title: "Embassy GolfLinks Business Park",
    subtitle: "Intermediate Ring Rd, Domlur, Bengaluru",
    area: "Domlur",
    pincode: "560071",
    lat: 12.9507,
    lng: 77.6416,
    category: "tech_park",
    provider: "bengaluru_curated",
  },
  {
    id: "bl_bagmane",
    title: "Bagmane Tech Park (Main Gate)",
    subtitle: "CV Raman Nagar, Bengaluru",
    area: "CV Raman Nagar",
    pincode: "560093",
    lat: 12.9809,
    lng: 77.6612,
    category: "tech_park",
    provider: "bengaluru_curated",
  },
  {
    id: "bl_koramangala_sony",
    title: "Koramangala 4th Block (Sony World Signal)",
    subtitle: "80 Feet Rd, Koramangala, Bengaluru",
    area: "Koramangala",
    pincode: "560034",
    lat: 12.9367,
    lng: 77.6269,
    category: "landmark",
    provider: "bengaluru_curated",
  },
  {
    id: "bl_hsr_27th",
    title: "HSR Layout Sector 2 (27th Main Gate)",
    subtitle: "27th Main Rd, HSR Layout, Bengaluru",
    area: "HSR Layout",
    pincode: "560102",
    lat: 12.9121,
    lng: 77.6446,
    category: "landmark",
    provider: "bengaluru_curated",
  },
  {
    id: "bl_jayanagar_4th",
    title: "Jayanagar 4th Block Shopping Complex",
    subtitle: "11th Main Rd, Jayanagar, Bengaluru",
    area: "Jayanagar",
    pincode: "560011",
    lat: 12.9299,
    lng: 77.5838,
    category: "landmark",
    provider: "bengaluru_curated",
  },
  {
    id: "bl_church_st",
    title: "Church Street & MG Road Junction",
    subtitle: "Shanthala Nagar, Ashok Nagar, Bengaluru",
    area: "MG Road",
    pincode: "560001",
    lat: 12.9756,
    lng: 77.6054,
    category: "landmark",
    provider: "bengaluru_curated",
  },
  {
    id: "bl_prestige_acropolis",
    title: "Prestige Acropolis Residences",
    subtitle: "Hosur Rd, Koramangala 8th Block, Bengaluru",
    area: "Koramangala",
    pincode: "560029",
    lat: 12.9396,
    lng: 77.6104,
    category: "apartment",
    provider: "bengaluru_curated",
  },
  {
    id: "bl_purva_highland",
    title: "Diamond District Apartments",
    subtitle: "Old Airport Rd, Kodihalli, Bengaluru",
    area: "Kodihalli",
    pincode: "560008",
    lat: 12.9597,
    lng: 77.6435,
    category: "apartment",
    provider: "bengaluru_curated",
  },
  {
    id: "bl_sobha_classic",
    title: "Salarpuria Greenage Apartments",
    subtitle: "Hosur Main Rd, Bommanahalli, Bengaluru",
    area: "Bommanahalli",
    pincode: "560068",
    lat: 12.9056,
    lng: 77.6249,
    category: "apartment",
    provider: "bengaluru_curated",
  },
  {
    id: "bl_prestige_shantiniketan",
    title: "Prestige Shantiniketan (Outside Inner Zone)",
    subtitle: "ITPL Main Rd, Whitefield, Bengaluru",
    area: "Whitefield",
    pincode: "560048",
    lat: 12.9896,
    lng: 77.7286,
    category: "apartment",
    provider: "bengaluru_curated",
  },
  {
    id: "bl_manyata",
    title: "Manyata Embassy Business Park (North Outer)",
    subtitle: "Outer Ring Rd, Nagawara, Bengaluru",
    area: "Nagawara",
    pincode: "560045",
    lat: 13.0451,
    lng: 77.6203,
    category: "tech_park",
    provider: "bengaluru_curated",
  },
];

export function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

export function estimateRoadFromStraightKm(distanceKm: number, busyExtraMins = 0): {
  estRoadKm: number;
  estTravelMins: number;
} {
  const estRoadKm = Number((distanceKm * 1.32).toFixed(2));
  // Average urban speed in Bengaluru ~21 km/h -> ~2.85 mins/km + 12 mins kitchen prep
  const estTravelMins = Math.max(12, Math.round(estRoadKm * 2.85 + 12 + busyExtraMins));
  return { estRoadKm, estTravelMins };
}

export function checkRestaurantDeliveryZone(
  pinLat: number,
  pinLng: number,
  restaurant: Pick<
    Restaurant,
    | "id"
    | "name"
    | "slug"
    | "area"
    | "lat"
    | "lng"
    | "deliveryRadiusKm"
    | "supportsPickup"
    | "isOpen"
    | "nextOpenAt"
    | "busyExtraMins"
  >
): DeliveryZoneResult {
  const distanceKm = haversineDistanceKm(pinLat, pinLng, restaurant.lat, restaurant.lng);
  const radiusKm = restaurant.deliveryRadiusKm > 0 ? restaurant.deliveryRadiusKm : 6;
  const { estRoadKm, estTravelMins } = estimateRoadFromStraightKm(distanceKm, restaurant.busyExtraMins || 0);
  const deliverable = distanceKm <= radiusKm;

  return {
    restaurantId: restaurant.id,
    restaurantName: restaurant.name,
    restaurantSlug: restaurant.slug,
    area: restaurant.area,
    deliverable,
    distanceKm,
    estRoadKm,
    estTravelMins,
    deliveryRadiusKm: radiusKm,
    supportsPickup: restaurant.supportsPickup,
    isOpen: restaurant.isOpen,
    nextOpenAt: restaurant.nextOpenAt,
  };
}

/**
 * Generates a closed 64-vertex GeoJSON Polygon circle in WGS84 representing a kitchen delivery boundary.
 */
export function buildDeliveryZoneCirclePolygon(
  centerLat: number,
  centerLng: number,
  radiusKm: number,
  steps = 48
): { type: "Feature"; geometry: { type: "Polygon"; coordinates: number[][][] } } {
  const coords: number[][] = [];
  const earthRadiusKm = 6371;
  const latRad = (centerLat * Math.PI) / 180;
  const dLat = radiusKm / earthRadiusKm;
  const dLng = dLat / Math.cos(latRad);

  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * 2 * Math.PI;
    const pLat = centerLat + (dLat * Math.sin(theta) * 180) / Math.PI;
    const pLng = centerLng + (dLng * Math.cos(theta) * 180) / Math.PI;
    coords.push([pLng, pLat]);
  }
  return {
    type: "Feature",
    geometry: {
      type: "Polygon",
      coordinates: [coords],
    },
  };
}

export function isGeoapifyConfigured(): boolean {
  return Boolean((process.env.GEOAPIFY_API_KEY || "").trim());
}

export async function autocompleteBengaluruPlaces(query: string): Promise<{
  results: BengaluruPlaceSuggestion[];
  provider: "geoapify" | "nominatim_and_curated";
}> {
  const q = query.trim();
  const qLower = q.toLowerCase();

  const curatedMatches = BENGALURU_LANDMARKS.filter(
    (p) =>
      !qLower ||
      p.title.toLowerCase().includes(qLower) ||
      p.subtitle.toLowerCase().includes(qLower) ||
      p.area.toLowerCase().includes(qLower) ||
      p.pincode.includes(qLower)
  ).slice(0, 6);

  if (q.length < 3) {
    return { results: curatedMatches, provider: "nominatim_and_curated" };
  }

  const geoKey = (process.env.GEOAPIFY_API_KEY || "").trim();
  if (geoKey) {
    try {
      const url = `https://api.geoapify.com/v1/geocode/autocomplete?text=${encodeURIComponent(
        `${q}, Bengaluru`
      )}&filter=circle:77.5946,12.9716,35000&bias=proximity:77.5946,12.9716&limit=6&apiKey=${encodeURIComponent(
        geoKey
      )}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
      if (res.ok) {
        const data = (await res.json()) as {
          features?: Array<{
            properties: {
              place_id?: string;
              address_line1?: string;
              address_line2?: string;
              suburb?: string;
              city?: string;
              postcode?: string;
              lat?: number;
              lon?: number;
              formatted?: string;
            };
          }>;
        };
        const apiList: BengaluruPlaceSuggestion[] = (data.features || [])
          .filter((f) => f.properties.lat && f.properties.lon)
          .map((f, idx) => ({
            id: f.properties.place_id || `geo_${idx}`,
            title: f.properties.address_line1 || f.properties.formatted || q,
            subtitle: f.properties.address_line2 || f.properties.formatted || "Bengaluru",
            area: f.properties.suburb || f.properties.city || "Bengaluru",
            pincode: f.properties.postcode || "560038",
            lat: Number(f.properties.lat),
            lng: Number(f.properties.lon),
            category: "geocoded",
            provider: "geoapify",
          }));
        return { results: [...curatedMatches, ...apiList].slice(0, 8), provider: "geoapify" };
      }
    } catch {
      // fall through to OSM Nominatim + curated
    }
  }

  try {
    const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
      `${q}, Bengaluru, Karnataka`
    )}&countrycodes=in&limit=5&addressdetails=1`;
    const res = await fetch(nomUrl, {
      headers: { "User-Agent": "SwiftBiteDeliveryApp/1.0 (contact@swiftbite.local)" },
      signal: AbortSignal.timeout(2500),
    });
    if (res.ok) {
      const items = (await res.json()) as Array<{
        place_id: number;
        display_name: string;
        lat: string;
        lon: string;
        address?: { suburb?: string; neighbourhood?: string; road?: string; postcode?: string };
      }>;
      const nomList: BengaluruPlaceSuggestion[] = items.map((it) => {
        const parts = it.display_name.split(",").map((s) => s.trim());
        return {
          id: `nom_${it.place_id}`,
          title: parts[0] || q,
          subtitle: parts.slice(1, 4).join(", "),
          area: it.address?.suburb || it.address?.neighbourhood || parts[1] || "Bengaluru",
          pincode: it.address?.postcode || "560038",
          lat: Number(it.lat),
          lng: Number(it.lon),
          category: "geocoded",
          provider: "nominatim",
        };
      });
      return {
        results: [...curatedMatches, ...nomList].slice(0, 8),
        provider: "nominatim_and_curated",
      };
    }
  } catch {
    // offline fallback to curated matches
  }

  return { results: curatedMatches, provider: "nominatim_and_curated" };
}

export async function reverseGeocodePin(
  lat: number,
  lng: number
): Promise<{
  line1: string;
  area: string;
  city: string;
  pincode: string;
  nearestLandmark: string;
  provider: "geoapify" | "nominatim" | "nearest_landmark";
}> {
  const nearest = [...BENGALURU_LANDMARKS].sort(
    (a, b) => haversineDistanceKm(lat, lng, a.lat, a.lng) - haversineDistanceKm(lat, lng, b.lat, b.lng)
  )[0];

  const geoKey = (process.env.GEOAPIFY_API_KEY || "").trim();
  if (geoKey) {
    try {
      const url = `https://api.geoapify.com/v1/geocode/reverse?lat=${lat}&lon=${lng}&apiKey=${encodeURIComponent(
        geoKey
      )}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
      if (res.ok) {
        const data = (await res.json()) as {
          features?: Array<{
            properties: {
              address_line1?: string;
              suburb?: string;
              city?: string;
              postcode?: string;
            };
          }>;
        };
        const p = data.features?.[0]?.properties;
        if (p) {
          return {
            line1: p.address_line1 || `${nearest.area} Main Rd`,
            area: p.suburb || nearest.area,
            city: p.city || "Bengaluru",
            pincode: p.postcode || nearest.pincode,
            nearestLandmark: nearest.title,
            provider: "geoapify",
          };
        }
      }
    } catch {
      // fall through
    }
  }

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&addressdetails=1`;
    const res = await fetch(url, {
      headers: { "User-Agent": "SwiftBiteDeliveryApp/1.0 (contact@swiftbite.local)" },
      signal: AbortSignal.timeout(2500),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        display_name?: string;
        address?: {
          road?: string;
          suburb?: string;
          neighbourhood?: string;
          city?: string;
          postcode?: string;
        };
      };
      const addr = data.address;
      if (addr) {
        const line = [addr.road, addr.neighbourhood || addr.suburb].filter(Boolean).join(", ");
        return {
          line1: line || (data.display_name ? data.display_name.split(",").slice(0, 2).join(", ") : nearest.area),
          area: addr.suburb || addr.neighbourhood || nearest.area,
          city: addr.city || "Bengaluru",
          pincode: addr.postcode || nearest.pincode,
          nearestLandmark: nearest.title,
          provider: "nominatim",
        };
      }
    }
  } catch {
    // fallback below
  }

  return {
    line1: `Near ${nearest.area}`,
    area: nearest.area,
    city: "Bengaluru",
    pincode: nearest.pincode,
    nearestLandmark: nearest.title,
    provider: "nearest_landmark",
  };
}

export async function estimateRoadRoute(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
  busyExtraMins = 0
): Promise<{
  distanceKm: number;
  durationMins: number;
  geometryCoords: Array<[number, number]>;
  provider: "geoapify" | "osrm" | "estimated";
}> {
  const straightKm = haversineDistanceKm(fromLat, fromLng, toLat, toLng);
  const geoKey = (process.env.GEOAPIFY_API_KEY || "").trim();

  if (geoKey) {
    try {
      const url = `https://api.geoapify.com/v1/routing?waypoints=${fromLat},${fromLng}|${toLat},${toLng}&mode=drive&apiKey=${encodeURIComponent(
        geoKey
      )}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
      if (res.ok) {
        const data = (await res.json()) as {
          features?: Array<{
            properties: { distance?: number; time?: number };
            geometry?: { coordinates?: number[][][] };
          }>;
        };
        const feat = data.features?.[0];
        if (feat?.properties) {
          const distanceKm = Number(((feat.properties.distance || straightKm * 1320) / 1000).toFixed(2));
          const driveMins = Math.round((feat.properties.time || distanceKm * 170) / 60);
          const rawCoords = feat.geometry?.coordinates?.[0] || [];
          return {
            distanceKm,
            durationMins: Math.max(10, driveMins + 10 + busyExtraMins),
            geometryCoords: rawCoords.map((c) => [Number(c[0]), Number(c[1])]),
            provider: "geoapify",
          };
        }
      }
    } catch {
      // fall through to OSRM
    }
  }

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`;
    const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
    if (res.ok) {
      const data = (await res.json()) as {
        routes?: Array<{
          distance: number;
          duration: number;
          geometry?: { coordinates?: Array<[number, number]> };
        }>;
      };
      const route = data.routes?.[0];
      if (route) {
        const distanceKm = Number((route.distance / 1000).toFixed(2));
        const driveMins = Math.round(route.duration / 60);
        return {
          distanceKm,
          durationMins: Math.max(10, driveMins + 10 + busyExtraMins),
          geometryCoords: route.geometry?.coordinates || [
            [fromLng, fromLat],
            [toLng, toLat],
          ],
          provider: "osrm",
        };
      }
    }
  } catch {
    // fall through to Haversine factor estimate
  }

  const fallback = estimateRoadFromStraightKm(straightKm, busyExtraMins);
  return {
    distanceKm: fallback.estRoadKm,
    durationMins: fallback.estTravelMins,
    geometryCoords: [
      [fromLng, fromLat],
      [toLng, toLat],
    ],
    provider: "estimated",
  };
}
