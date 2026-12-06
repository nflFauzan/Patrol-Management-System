import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Search, Loader2, LocateFixed, MapPin, X } from 'lucide-react';

interface AreaLeafletMapProps {
  latitude: number | null;
  longitude: number | null;
  onChangeLocation?: (lat: number, lng: number) => void;
  mode: 'create' | 'edit' | 'view';
  areaName?: string;
  geofenceRadius?: number;
  readOnly?: boolean;
}

function createGoldPinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'area-gold-pin-icon',
    iconSize: [34, 44],
    iconAnchor: [17, 42],
    popupAnchor: [0, -38],
    html: `
      <svg width="34" height="44" viewBox="0 0 34 44" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M17 1C8.716 1 2 7.716 2 16C2 26.8 15.22 41.27 16.29 42.42C16.67 42.83 17.33 42.83 17.71 42.42C18.78 41.27 32 26.8 32 16C32 7.716 25.284 1 17 1Z" fill="#D4A84B" stroke="#0B0B0D" stroke-width="2"/>
        <circle cx="17" cy="16" r="6" fill="#0B0B0D" stroke="#F5F5F7" stroke-width="1.5"/>
      </svg>
    `,
  });
}

export const AreaLeafletMap: React.FC<AreaLeafletMapProps> = ({
  latitude,
  longitude,
  onChangeLocation,
  mode,
  areaName = 'Area / Site',
  geofenceRadius = 100,
  readOnly = false,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const searchWrapperRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const circleRef = useRef<L.Circle | null>(null);

  const onChangeLocationRef = useRef(onChangeLocation);
  const geofenceRadiusRef = useRef(geofenceRadius);
  const areaNameRef = useRef(areaName);
  const readOnlyRef = useRef(readOnly);

  onChangeLocationRef.current = onChangeLocation;
  geofenceRadiusRef.current = geofenceRadius;
  areaNameRef.current = areaName;
  readOnlyRef.current = readOnly;

  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    const handleOutside = (ev: MouseEvent) => {
      if (searchWrapperRef.current && !searchWrapperRef.current.contains(ev.target as Node)) {
        setShowSearchResults(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapInstanceRef.current) return;

    const initialLat = latitude ?? -6.2088;
    const initialLng = longitude ?? 106.8456;
    const initialZoom = latitude && longitude ? (mode === 'edit' ? 17 : 15) : 12;

    const map = L.map(container, {
      zoom: initialZoom,
      center: [initialLat, initialLng],
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    mapInstanceRef.current = map;

    const upsertMarkerAndCircle = (lat: number, lng: number) => {
      const latLng: [number, number] = [lat, lng];
      if (markerRef.current) {
        markerRef.current.setLatLng(latLng);
      } else {
        const marker = L.marker(latLng, {
          draggable: !readOnlyRef.current,
          riseOnHover: true,
          icon: createGoldPinIcon(),
        }).addTo(map);

        if (!readOnlyRef.current) {
          marker.on('drag', (e: any) => {
            const pos = e.target.getLatLng();
            const rLat = parseFloat(pos.lat.toFixed(6));
            const rLng = parseFloat(pos.lng.toFixed(6));
            onChangeLocationRef.current?.(rLat, rLng);
            if (circleRef.current) {
              circleRef.current.setLatLng(pos);
            }
          });

          marker.on('dragend', (e: any) => {
            const pos = e.target.getLatLng();
            onChangeLocationRef.current?.(
              parseFloat(pos.lat.toFixed(6)),
              parseFloat(pos.lng.toFixed(6)),
            );
          });
        }

        markerRef.current = marker;
      }

      if (circleRef.current) {
        circleRef.current.setLatLng(latLng);
        circleRef.current.setRadius(geofenceRadiusRef.current || 100);
      } else {
        const circle = L.circle(latLng, {
          color: '#D4A84B',
          fillColor: '#D4A84B',
          fillOpacity: 0.18,
          weight: 2,
          radius: geofenceRadiusRef.current || 100,
        }).addTo(map);
        circleRef.current = circle;
      }
    };

    if (latitude !== null && longitude !== null) {
      upsertMarkerAndCircle(latitude, longitude);
      if (mode === 'edit' && markerRef.current) {
        markerRef.current.bindPopup(`Lokasi: ${areaNameRef.current}`);
      }
    }

    if (!readOnlyRef.current) {
      map.on('click', (ev: L.LeafletMouseEvent) => {
        const lat = parseFloat(ev.latlng.lat.toFixed(6));
        const lng = parseFloat(ev.latlng.lng.toFixed(6));
        onChangeLocationRef.current?.(lat, lng);
        upsertMarkerAndCircle(lat, lng);
      });
    }

    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 220);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        map.invalidateSize();
      });
      observer.observe(container);
    }

    return () => {
      window.clearTimeout(timer);
      if (observer) observer.disconnect();
      map.remove();
      mapInstanceRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || latitude === null || longitude === null) return;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;

    const currentLatLng = markerRef.current?.getLatLng();
    const coordsChanged =
      !currentLatLng ||
      Math.abs(currentLatLng.lat - latitude) > 1e-6 ||
      Math.abs(currentLatLng.lng - longitude) > 1e-6;

    const newLatLng: [number, number] = [latitude, longitude];

    if (markerRef.current) {
      markerRef.current.setLatLng(newLatLng);
    } else {
      const marker = L.marker(newLatLng, {
        draggable: !readOnly,
        riseOnHover: true,
        icon: createGoldPinIcon(),
      }).addTo(map);

      if (!readOnly) {
        marker.on('drag', (e: any) => {
          const pos = e.target.getLatLng();
          onChangeLocationRef.current?.(
            parseFloat(pos.lat.toFixed(6)),
            parseFloat(pos.lng.toFixed(6)),
          );
          if (circleRef.current) {
            circleRef.current.setLatLng(pos);
          }
        });
      }
      markerRef.current = marker;
    }

    if (circleRef.current) {
      circleRef.current.setLatLng(newLatLng);
      circleRef.current.setRadius(geofenceRadius || 100);
    } else {
      circleRef.current = L.circle(newLatLng, {
        color: '#D4A84B',
        fillColor: '#D4A84B',
        fillOpacity: 0.18,
        weight: 2,
        radius: geofenceRadius || 100,
      }).addTo(map);
    }

    if (coordsChanged) {
      map.panTo(newLatLng);
    }
  }, [latitude, longitude, geofenceRadius]);

  const handleSearch = async () => {
    const q = searchQuery.trim();
    if (!q) return;

    setIsSearching(true);
    setShowSearchResults(true);
    setSearchError(null);
    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=6&q=${encodeURIComponent(q)}`,
      );
      if (!resp.ok) {
        throw new Error('Gagal menghubungi layanan peta');
      }
      const data = await resp.json();
      setSearchResults(Array.isArray(data) ? data : []);
    } catch {
      setSearchResults([]);
      setSearchError('Pencarian alamat gagal. Coba kata kunci lain atau klik langsung pada peta.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleSelectSearchResult = (item: any) => {
    const lat = parseFloat(parseFloat(item.lat).toFixed(6));
    const lon = parseFloat(parseFloat(item.lon).toFixed(6));
    onChangeLocation?.(lat, lon);
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setView([lat, lon], 17);
    }
    setShowSearchResults(false);
    setSearchQuery(item.display_name || '');
  };

  const handleUseCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setSearchError('Perangkat atau browser tidak mendukung deteksi lokasi GPS.');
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
        onChangeLocation?.(lat, lng);
        if (mapInstanceRef.current) {
          mapInstanceRef.current.setView([lat, lng], 17);
        }
        setIsLocating(false);
      },
      (err) => {
        setIsLocating(false);
        const msg =
          err.code === err.PERMISSION_DENIED
            ? 'Izin akses lokasi ditolak browser. Aktifkan izin lokasi lalu coba lagi.'
            : err.code === err.TIMEOUT
              ? 'Waktu deteksi lokasi GPS habis. Pastikan GPS atau Wi-Fi aktif.'
              : 'Gagal mendeteksi lokasi saat ini. Silakan klik langsung pada peta.';
        setSearchError(msg);
        setSearchResults([]);
        setShowSearchResults(true);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  };

  return (
    <div className="relative w-full space-y-2.5">
      {!readOnly && (
        <div ref={searchWrapperRef} className="relative z-20">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search
              aria-hidden="true"
              className="w-4 h-4 text-[#A1A1A6] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="text"
              aria-label="Cari alamat lokasi di peta"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.stopPropagation();
                  handleSearch();
                } else if (e.key === 'Escape') {
                  setShowSearchResults(false);
                }
              }}
              placeholder="Cari kota, nama gedung, atau jalan..."
              className="w-full min-h-[44px] pl-9 pr-9 py-2 text-xs bg-[#111113] border border-[#2E2E32] rounded-[10px] text-[#F5F5F7] placeholder:text-[#6B6B70] focus:outline-none focus:border-[#D4A84B] focus:ring-2 focus:ring-[#D4A84B]/25 transition"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Bersihkan pencarian peta"
                onClick={() => {
                  setSearchQuery('');
                  setSearchResults([]);
                  setShowSearchResults(false);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#A1A1A6] hover:text-[#F5F5F7] rounded"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSearch}
              disabled={isSearching}
              className="flex-1 sm:flex-none min-h-[44px] px-4 py-2 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] disabled:opacity-60 text-[#0B0B0D] text-xs font-semibold flex items-center justify-center gap-1.5 transition"
            >
              {isSearching ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Search className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Cari</span>
            </button>

            <button
              type="button"
              onClick={handleUseCurrentLocation}
              disabled={isLocating}
              title="Gunakan lokasi GPS perangkat saat ini"
              className="flex-1 sm:flex-none min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[#242428] hover:bg-[#2E2E32] disabled:opacity-60 text-[#F5F5F7] border border-[#2E2E32] hover:border-[#D4A84B]/50 text-xs font-semibold flex items-center justify-center gap-1.5 transition whitespace-nowrap"
            >
              {isLocating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4A84B]" aria-hidden="true" />
              ) : (
                <LocateFixed className="w-3.5 h-3.5 text-[#D4A84B]" aria-hidden="true" />
              )}
              <span>Lokasi Saya</span>
            </button>
          </div>
        </div>

        {showSearchResults && (searchResults.length > 0 || searchError || !isSearching) && (
          <div
            role="listbox"
            className="absolute left-0 right-0 mt-1.5 max-h-52 overflow-y-auto bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] shadow-2xl z-50 text-xs divide-y divide-[#2E2E32]"
          >
            {searchError ? (
              <div className="px-3.5 py-2.5 text-[#FF3B30]">{searchError}</div>
            ) : searchResults.length === 0 && !isSearching ? (
              <div className="px-3.5 py-2.5 text-[#A1A1A6]">
                Lokasi tidak ditemukan. Coba kata kunci lain atau klik langsung pada peta.
              </div>
            ) : (
              searchResults.map((res: any, idx: number) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSelectSearchResult(res)}
                  className="w-full text-left px-3.5 py-2.5 hover:bg-[#242428] transition flex items-start gap-2.5"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#D4A84B] shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="font-medium text-[#F5F5F7] line-clamp-1">{res.display_name}</p>
                    <p className="text-[11px] text-[#A1A1A6] tabular-nums mt-0.5">
                      {Number(res.lat).toFixed(6)}, {Number(res.lon).toFixed(6)}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        )}
        </div>
      )}

      <div className="relative rounded-[10px] overflow-hidden border border-[#2E2E32] bg-[#111113]">
        <div
          ref={mapContainerRef}
          data-testid="area-leaflet-map"
          className="area-map-no-lag area-map-dark w-full h-[280px] sm:h-[320px] z-10"
        />
        <div className="px-3 py-2 bg-[#111113] border-t border-[#2E2E32] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#A1A1A6]">
          <span className="flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#D4A84B]" aria-hidden="true" />
            <span>
              {readOnly
                ? 'Titik pusat area dan radius batas absen geofence'
                : 'Klik peta atau geser pin emas untuk presisi titik koordinat'}
            </span>
          </span>
          <span className="font-mono tabular-nums text-[#F5F5F7]">
            {(latitude ?? -6.2088).toFixed(6)}, {(longitude ?? 106.8456).toFixed(6)} (Radius{' '}
            <strong className="text-[#D4A84B]">{geofenceRadius}m</strong>)
          </span>
        </div>
      </div>
    </div>
  );
};
