'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Search, Loader2, LocateFixed } from 'lucide-react';
import 'leaflet/dist/leaflet.css';

interface AreaLeafletMapProps {
  latitude: number | null;
  longitude: number | null;
  onChangeLocation: (lat: number, lng: number) => void;
  mode: 'create' | 'edit';
  areaName?: string;
  geofenceRadius?: number;
}

export default function AreaLeafletMap({
  latitude,
  longitude,
  onChangeLocation,
  mode,
  areaName = 'Area / Site',
  geofenceRadius = 100,
}: AreaLeafletMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markerRef = useRef<any>(null);
  const circleRef = useRef<any>(null);
  const onChangeLocationRef = useRef(onChangeLocation);
  const geofenceRadiusRef = useRef(geofenceRadius);
  const areaNameRef = useRef(areaName);

  onChangeLocationRef.current = onChangeLocation;
  geofenceRadiusRef.current = geofenceRadius;
  areaNameRef.current = areaName;

  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function initMap() {
      if (!mapContainerRef.current) return;
      if (mapInstanceRef.current) return;

      const L = await import('leaflet');
      if (!isMounted || !mapContainerRef.current) return;

      // Fix standard leaflet icon path in Next.js
      delete (L.Icon.Default.prototype as any)._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
        iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
        shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
      });

      const initialLat = latitude ?? -6.2088;
      const initialLng = longitude ?? 106.8456;
      const initialZoom = latitude && longitude ? (mode === 'edit' ? 17 : 15) : 12;

      const map = L.map(mapContainerRef.current, {
        zoom: initialZoom,
        center: [initialLat, initialLng],
      });

      const tilesURL = 'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png';
      L.tileLayer(tilesURL, {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19,
      }).addTo(map);

      mapInstanceRef.current = map;

      const upsertMarkerAndCircle = (lat: number, lng: number) => {
        const latLng: [number, number] = [lat, lng];
        if (markerRef.current) {
          markerRef.current.setLatLng(latLng);
        } else {
          const marker = L.marker(latLng, {
            draggable: true,
            riseOnHover: true,
          }).addTo(map);

          marker.on('drag', (e: any) => {
            const pos = e.target.getLatLng();
            const rLat = parseFloat(pos.lat.toFixed(6));
            const rLng = parseFloat(pos.lng.toFixed(6));
            onChangeLocationRef.current(rLat, rLng);
            if (circleRef.current) {
              circleRef.current.setLatLng(pos);
            }
          });
          markerRef.current = marker;
        }

        if (circleRef.current) {
          circleRef.current.setLatLng(latLng);
          circleRef.current.setRadius(geofenceRadiusRef.current || 100);
        } else {
          const circle = L.circle(latLng, {
            color: '#0284c7',
            fillColor: '#38bdf8',
            fillOpacity: 0.25,
            weight: 2,
            radius: geofenceRadiusRef.current || 100,
          }).addTo(map);
          circleRef.current = circle;
        }
      };

      if (latitude !== null && longitude !== null) {
        upsertMarkerAndCircle(latitude, longitude);
        if (mode === 'edit' && markerRef.current) {
          markerRef.current.bindPopup(`Lokasi: ${areaNameRef.current}`).openPopup();
        }
      }

      map.on('click', (ev: any) => {
        const lat = parseFloat(ev.latlng.lat.toFixed(6));
        const lng = parseFloat(ev.latlng.lng.toFixed(6));
        onChangeLocationRef.current(lat, lng);
        upsertMarkerAndCircle(lat, lng);
      });

      setTimeout(() => {
        if (isMounted && mapInstanceRef.current) {
          mapInstanceRef.current.invalidateSize();
        }
      }, 250);
    }

    initMap();

    return () => {
      isMounted = false;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markerRef.current = null;
        circleRef.current = null;
      }
    };
  }, []);

  // Sync external changes to marker/circle (lat/lng/radius)
  useEffect(() => {
    if (!mapInstanceRef.current || latitude === null || longitude === null) return;
    const currentLatLng = markerRef.current?.getLatLng();
    const coordsChanged =
      !currentLatLng ||
      Math.abs(currentLatLng.lat - latitude) > 1e-6 ||
      Math.abs(currentLatLng.lng - longitude) > 1e-6;

    import('leaflet').then((L) => {
      if (!mapInstanceRef.current) return;
      const newLatLng = [latitude, longitude] as [number, number];

      if (markerRef.current) {
        markerRef.current.setLatLng(newLatLng);
      } else {
        const marker = L.marker(newLatLng, {
          draggable: true,
          riseOnHover: true,
        }).addTo(mapInstanceRef.current);

        marker.on('drag', (e: any) => {
          const latLng = e.target.getLatLng();
          onChangeLocationRef.current(
            parseFloat(latLng.lat.toFixed(6)),
            parseFloat(latLng.lng.toFixed(6)),
          );
          if (circleRef.current) {
            circleRef.current.setLatLng(latLng);
          }
        });
        markerRef.current = marker;
      }

      if (circleRef.current) {
        circleRef.current.setLatLng(newLatLng);
        circleRef.current.setRadius(geofenceRadius || 100);
      } else {
        const circle = L.circle(newLatLng, {
          color: '#0284c7',
          fillColor: '#38bdf8',
          fillOpacity: 0.25,
          weight: 2,
          radius: geofenceRadius || 100,
        }).addTo(mapInstanceRef.current);
        circleRef.current = circle;
      }

      if (coordsChanged) {
        mapInstanceRef.current.panTo(newLatLng);
      }
    });
  }, [latitude, longitude, geofenceRadius]);

  // Nominatim Search Handler (NO nested <form> to prevent parent form submission / full page refresh)
  const handleSearch = async () => {
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    setShowSearchResults(true);
    setSearchError(null);
    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=6&q=${encodeURIComponent(
          searchQuery.trim(),
        )}`,
      );
      if (!resp.ok) {
        throw new Error('Gagal menghubungi layanan peta');
      }
      const data = await resp.json();
      setSearchResults(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Nominatim search error:', err);
      setSearchResults([]);
      setSearchError('Pencarian lokasi gagal. Coba lagi atau klik langsung pada peta.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleSelectSearchResult = (item: any) => {
    const lat = parseFloat(parseFloat(item.lat).toFixed(6));
    const lon = parseFloat(parseFloat(item.lon).toFixed(6));
    onChangeLocation(lat, lon);

    if (mapInstanceRef.current) {
      mapInstanceRef.current.setView([lat, lon], 17);
    }
    setShowSearchResults(false);
    setSearchQuery(item.display_name);
  };

  // Use browser Geolocation API to pick current user coordinates
  const handleUseCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setSearchError('Browser tidak mendukung deteksi lokasi GPS.');
      setShowSearchResults(true);
      return;
    }

    setIsLocating(true);
    setSearchError(null);
    setShowSearchResults(false);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = parseFloat(position.coords.latitude.toFixed(6));
        const lng = parseFloat(position.coords.longitude.toFixed(6));
        onChangeLocation(lat, lng);
        if (mapInstanceRef.current) {
          mapInstanceRef.current.setView([lat, lng], 17);
        }
        setIsLocating(false);
      },
      (err) => {
        setIsLocating(false);
        const msg =
          err.code === err.PERMISSION_DENIED
            ? 'Izin akses lokasi ditolak oleh browser. Aktifkan izin lokasi lalu coba lagi.'
            : err.code === err.TIMEOUT
              ? 'Waktu deteksi lokasi GPS habis. Pastikan sinyal GPS/Wi-Fi aktif.'
              : 'Gagal mendeteksi lokasi saat ini. Silakan klik langsung pada peta.';
        setSearchError(msg);
        setSearchResults([]);
        setShowSearchResults(true);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  };

  return (
    <div className="relative w-full">
      {/* Search Bar (div instead of nested form to prevent full-page reload) */}
      <div className="mb-2 relative z-20">
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5">
          <div className="relative flex-1 min-w-[180px]">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.stopPropagation();
                  handleSearch();
                }
              }}
              placeholder="Cari lokasi berdasarkan nama kota, gedung, atau jalan..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200/90 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-400 bg-white/90 backdrop-blur-sm shadow-xs"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
          </div>
          <button
            type="button"
            onClick={handleSearch}
            disabled={isSearching}
            className="px-3.5 py-2 bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-60 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition cursor-pointer shadow-xs"
          >
            {isSearching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            <span>Cari</span>
          </button>
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={isLocating}
            title="Gunakan lokasi GPS saya saat ini"
            aria-label="Pilih lokasi saya saat ini"
            className="px-3.5 py-2 bg-white/85 hover:bg-white disabled:opacity-60 text-slate-700 hover:text-sky-700 border border-slate-200/90 hover:border-sky-300 text-xs font-semibold rounded-xl flex items-center gap-1.5 transition cursor-pointer shadow-xs backdrop-blur-sm whitespace-nowrap"
          >
            {isLocating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-600" />
            ) : (
              <LocateFixed className="w-3.5 h-3.5 text-sky-600" />
            )}
            <span>Lokasi Saya</span>
          </button>
        </div>

        {/* Search Results Dropdown */}
        {showSearchResults && (searchResults.length > 0 || searchError || !isSearching) && (
          <div className="absolute left-0 right-0 mt-1 max-h-48 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-xl z-50 text-xs divide-y divide-slate-100">
            {searchError ? (
              <div className="px-3 py-2 text-rose-600">{searchError}</div>
            ) : searchResults.length === 0 && !isSearching ? (
              <div className="px-3 py-2 text-slate-500">Lokasi tidak ditemukan. Coba kata kunci lain.</div>
            ) : (
              searchResults.map((res: any, idx: number) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSelectSearchResult(res)}
                  className="w-full text-left px-3 py-2 hover:bg-blue-50 transition flex flex-col cursor-pointer"
                >
                  <span className="font-semibold text-slate-800 line-clamp-1">{res.display_name}</span>
                  <span className="text-[10px] text-slate-500">
                    Lat: {res.lat}, Lon: {res.lon}
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Map Container */}
      <div
        ref={mapContainerRef}
        id="map"
        className="w-full h-[36vh] min-h-[260px] rounded-md overflow-hidden border border-slate-200 z-10"
      />
    </div>
  );
}
