'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import type { GeoJSONSource, Map as MapLibreMap, Marker } from 'maplibre-gl';
import { useEffect, useRef } from 'react';
import { useWords } from '@/components/lib/use-language';
import type { Track } from '@/contract/track';
import { DARK_TRACK_STYLE } from './dark-style';
import { curvedArc, tiffinShare } from './geometry';

type TileMapProps = {
  track: Track;
  destinationLabel: string;
  onFallback: () => void;
};

const TIFFIN_SVG_HTML =
  '<svg class="tiffin-svg" viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">' +
  '<circle cx="18" cy="18" r="16.5" fill="#1a1614" stroke="#ffc233" stroke-width="2.2"/>' +
  '<path d="M13 10.5v-1.2a5 5 0 0 1 10 0v1.2" fill="none" stroke="#ffcf9f" stroke-width="1.8" stroke-linecap="round"/>' +
  '<rect x="11" y="10.5" width="14" height="4.2" rx="1.4" fill="#ff8a1f"/>' +
  '<rect x="11" y="15.5" width="14" height="4.2" rx="1.2" fill="#ffc233"/>' +
  '<rect x="11" y="20.5" width="14" height="4.8" rx="1.6" fill="#ff5230"/>' +
  '<path d="M10.5 11.5v11.5M25.5 11.5v11.5" stroke="#fffaf6" stroke-width="1.4" stroke-linecap="round"/>' +
  '</svg>';

/** MapLibre GL JS map with OpenFreeMap dark tiles, curved direct line, kitchen countdown, and tiffin marker. */
export default function TileMap({ track, destinationLabel, onFallback }: TileMapProps) {
  const t = useWords();
  const boxRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const loadedRef = useRef(false);
  const kitchenPillRef = useRef<HTMLSpanElement | null>(null);
  const destLabelRef = useRef<HTMLSpanElement | null>(null);
  const tiffinMarkerRef = useRef<Marker | null>(null);
  const tiffinElRef = useRef<HTMLDivElement | null>(null);
  const onFallbackRef = useRef(onFallback);
  const latestRef = useRef({ track, destinationLabel, t });

  useEffect(() => {
    onFallbackRef.current = onFallback;
  }, [onFallback]);

  useEffect(() => {
    latestRef.current = { track, destinationLabel, t };
  }, [track, destinationLabel, t]);

  const places = track.places!;
  const kitchenLng = places.kitchen.lng;
  const kitchenLat = places.kitchen.lat;
  const destLng = places.destination.lng;
  const destLat = places.destination.lat;
  const kitchenName = track.kitchen_name;
  const orderId = track.order_id;

  const syncOverlays = () => {
    const { track: cur, destinationLabel: destTxt, t: words } = latestRef.current;
    if (destLabelRef.current) destLabelRef.current.textContent = destTxt;
    if (kitchenPillRef.current) {
      if (cur.status === 'PREPARING' && cur.prep_minutes_left !== null) {
        kitchenPillRef.current.textContent = words('{minutes} min cooking', { minutes: cur.prep_minutes_left });
        kitchenPillRef.current.hidden = false;
      } else {
        kitchenPillRef.current.hidden = true;
      }
    }

    const share = tiffinShare(cur);
    const { points, pointAt } = curvedArc({ lat: kitchenLat, lng: kitchenLng }, { lat: destLat, lng: destLng });
    const tiffinEl = tiffinElRef.current;
    const marker = tiffinMarkerRef.current;
    if (tiffinEl && marker) {
      if (share === null) {
        tiffinEl.hidden = true;
        delete tiffinEl.dataset.share;
      } else {
        tiffinEl.hidden = false;
        tiffinEl.dataset.share = share.toFixed(3);
        const svg = tiffinEl.querySelector('svg');
        if (svg) svg.classList.toggle('moving', cur.status === 'OUT_FOR_DELIVERY');
        marker.setLngLat(pointAt(share));
      }
    }

    const map = mapRef.current;
    if (map && loadedRef.current) {
      const src = map.getSource('track-progress') as GeoJSONSource | undefined;
      if (src) {
        const coords = share && share > 0 ? points.slice(0, Math.max(2, Math.round(share * (points.length - 1)) + 1)) : [];
        src.setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } });
      }
    }
  };

  // Create MapLibre instance only once per order coordinates; dynamically imported so initial page load stays light.
  useEffect(() => {
    const container = boxRef.current;
    if (!container) return;

    let disposed = false;
    let map: MapLibreMap | null = null;
    let observer: ResizeObserver | null = null;
    loadedRef.current = false;

    const timeout = setTimeout(() => {
      if (!loadedRef.current && !disposed) {
        onFallbackRef.current();
      }
    }, 5000);

    const fit = (target: MapLibreMap) => {
      const minLng = Math.min(kitchenLng, destLng);
      const maxLng = Math.max(kitchenLng, destLng);
      const minLat = Math.min(kitchenLat, destLat);
      const maxLat = Math.max(kitchenLat, destLat);
      if (Math.hypot(maxLng - minLng, maxLat - minLat) > 1e-4) {
        target.fitBounds(
          [[minLng, minLat], [maxLng, maxLat]],
          { padding: { top: 58, bottom: 62, left: 60, right: 60 }, maxZoom: 14.5, duration: 0 },
        );
      }
    };

    void import('maplibre-gl').then((maplibregl) => {
      if (disposed || !container) return;

      maplibregl.setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href);

      const { points, pointAt } = curvedArc({ lat: kitchenLat, lng: kitchenLng }, { lat: destLat, lng: destLng });
      const mid = pointAt(0.5);

      try {
        map = new maplibregl.Map({
          container,
          style: DARK_TRACK_STYLE,
          center: mid,
          zoom: 12,
          attributionControl: false,
          interactive: false, // a finger or a wheel on the map scrolls the page
        });
      } catch {
        clearTimeout(timeout);
        onFallbackRef.current();
        return;
      }

      mapRef.current = map;
      map.addControl(new maplibregl.AttributionControl({ compact: false }), 'bottom-right');
      fit(map);

      observer = new ResizeObserver(() => {
        if (!disposed && map) {
          map.resize();
          fit(map);
        }
      });
      observer.observe(container);

      // Kitchen marker
      const kitchenEl = document.createElement('div');
      kitchenEl.className = 'ml-pin ml-pin-kitchen';
      const dotK = document.createElement('span');
      dotK.className = 'ml-dot ml-dot-kitchen';
      const badgeK = document.createElement('span');
      badgeK.className = 'track-badge';
      badgeK.textContent = kitchenName;
      const cookPill = document.createElement('span');
      cookPill.className = 'track-cook-pill';
      cookPill.hidden = true;
      kitchenPillRef.current = cookPill;
      kitchenEl.append(dotK, badgeK, cookPill);
      new maplibregl.Marker({ element: kitchenEl, anchor: 'center' }).setLngLat([kitchenLng, kitchenLat]).addTo(map);

      // Destination marker
      const destEl = document.createElement('div');
      destEl.className = 'ml-pin ml-pin-dest';
      const dotD = document.createElement('span');
      dotD.className = 'ml-dot ml-dot-dest';
      const badgeD = document.createElement('span');
      badgeD.className = 'track-badge';
      badgeD.textContent = latestRef.current.destinationLabel;
      destLabelRef.current = badgeD;
      destEl.append(dotD, badgeD);
      new maplibregl.Marker({ element: destEl, anchor: 'center' }).setLngLat([destLng, destLat]).addTo(map);

      // Tiffin marker (above kitchen/destination pins)
      const tiffinEl = document.createElement('div');
      tiffinEl.className = 'ml-tiffin';
      tiffinEl.dataset.testid = 'track-tiffin';
      tiffinEl.innerHTML = TIFFIN_SVG_HTML;
      tiffinEl.hidden = true;
      tiffinElRef.current = tiffinEl;
      tiffinMarkerRef.current = new maplibregl.Marker({ element: tiffinEl, anchor: 'center' })
        .setLngLat([kitchenLng, kitchenLat])
        .addTo(map);

      // Apply current state immediately (important for static statuses like DELIVERED or PREPARING).
      syncOverlays();

      map.on('load', () => {
        if (disposed || !map) return;
        loadedRef.current = true;
        clearTimeout(timeout);

        map.addSource('track-arc', {
          type: 'geojson',
          data: {
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: points },
          },
        });
        map.addLayer({
          id: 'track-arc-glow',
          type: 'line',
          source: 'track-arc',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': '#ffcf9f', 'line-opacity': 0.25, 'line-width': 6 },
        });
        map.addLayer({
          id: 'track-arc-line',
          type: 'line',
          source: 'track-arc',
          layout: { 'line-cap': 'round' },
          paint: { 'line-color': '#fffaf6', 'line-opacity': 0.85, 'line-width': 2.2, 'line-dasharray': [2, 2] },
        });

        map.addSource('track-progress', {
          type: 'geojson',
          data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [] } },
        });
        map.addLayer({
          id: 'track-progress-line',
          type: 'line',
          source: 'track-progress',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': '#ff8a1f', 'line-width': 3.2 },
        });
        syncOverlays();
      });

      map.on('error', (event) => {
        const sourceId = (event as { sourceId?: string }).sourceId;
        if (!loadedRef.current && !disposed && (!sourceId || sourceId === 'openmaptiles')) {
          clearTimeout(timeout);
          onFallbackRef.current();
        }
      });
    }).catch(() => {
      if (!disposed) {
        clearTimeout(timeout);
        onFallbackRef.current();
      }
    });

    return () => {
      disposed = true;
      clearTimeout(timeout);
      observer?.disconnect();
      tiffinMarkerRef.current = null;
      kitchenPillRef.current = null;
      destLabelRef.current = null;
      tiffinElRef.current = null;
      map?.remove();
      mapRef.current = null;
    };
    // Intentionally recreate map only when the order or its endpoints change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId, kitchenLng, kitchenLat, destLng, destLat]);

  useEffect(() => {
    syncOverlays();
  });

  return (
    <div className="track-canvas" data-track-mode="tiles">
      <div className="track-map-box" ref={boxRef} />
      <div className="track-overlay-top">
        <span className="track-line-note">{t('Direct line, not the road. Simulated ride.')}</span>
      </div>
    </div>
  );
}
