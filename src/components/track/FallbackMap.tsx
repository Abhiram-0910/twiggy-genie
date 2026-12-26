'use client';

import { useId } from 'react';
import { useWords } from '@/components/lib/use-language';
import type { Track } from '@/contract/track';
import { curvedArc, tiffinShare } from './geometry';
import { TiffinMark } from './TiffinMark';

type FallbackProps = {
  track: Track;
  destinationLabel: string;
};

/** Project kitchen & destination onto a padded 360x170 SVG frame preserving aspect ratio. */
function projectPoints(kitchen: { lat: number; lng: number }, destination: { lat: number; lng: number }) {
  const cosLat = Math.cos(((kitchen.lat + destination.lat) / 2) * (Math.PI / 180));
  const rawDx = (destination.lng - kitchen.lng) * cosLat;
  const rawDy = destination.lat - kitchen.lat;
  const len = Math.hypot(rawDx, rawDy);
  const w = 360;
  const h = 170;
  const padX = 56;
  const padY = 44;

  if (len < 1e-6) {
    return { k: { x: w * 0.35, y: h * 0.55 }, d: { x: w * 0.65, y: h * 0.55 } };
  }

  const maxSpanX = w - padX * 2;
  const maxSpanY = h - padY * 2;
  const scale = Math.min(
    Math.abs(rawDx) > 1e-6 ? maxSpanX / Math.abs(rawDx) : maxSpanX,
    Math.abs(rawDy) > 1e-6 ? maxSpanY / Math.abs(rawDy) : maxSpanY,
  );
  // Ensure points never sit on top of each other when span is tiny in one axis.
  const sx = rawDx * scale;
  const sy = -rawDy * scale;
  const minWidth = 110;
  const norm = Math.hypot(sx, sy);
  const boost = norm < minWidth ? minWidth / Math.max(norm, 1) : 1;
  const finalDx = Math.max(-maxSpanX, Math.min(maxSpanX, sx * boost));
  const finalDy = Math.max(-maxSpanY, Math.min(maxSpanY, sy * boost));

  const cx = w / 2;
  const cy = h / 2 + 6;
  return {
    k: { x: cx - finalDx / 2, y: cy - finalDy / 2 },
    d: { x: cx + finalDx / 2, y: cy + finalDy / 2 },
  };
}

/** Our own dark drawing without map tiles: kitchen, destination, light curved line, distance, and tiffin box. */
export function FallbackMap({ track, destinationLabel }: FallbackProps) {
  const t = useWords();
  const patternId = useId();
  const places = track.places!;
  const { k, d } = projectPoints(places.kitchen, places.destination);
  const { points, pointAt } = curvedArc({ lat: k.y, lng: k.x }, { lat: d.y, lng: d.x }, 32);
  const ctrl = pointAt(0.5);
  // Quadratic control point C = 2 * B(0.5) - 0.5 * (P0 + P1)
  const cx = 2 * ctrl[0] - 0.5 * (k.x + d.x);
  const cy = 2 * ctrl[1] - 0.5 * (k.y + d.y);
  const pathD = `M ${k.x.toFixed(1)} ${k.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${d.x.toFixed(1)} ${d.y.toFixed(1)}`;
  const share = tiffinShare(track);
  const tiffinPos = share === null ? null : pointAt(share);

  const kmText = t('{km} km', { km: track.km_left ?? track.distance_km });
  const cookingText = track.status === 'PREPARING' && track.prep_minutes_left !== null
    ? t('{minutes} min cooking', { minutes: track.prep_minutes_left })
    : null;

  return (
    <div className="track-canvas track-fallback" data-track-mode="fallback">
      <svg className="track-svg" viewBox="0 0 360 170" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <defs>
          <pattern id={patternId} width="24" height="24" patternUnits="userSpaceOnUse">
            <circle cx="12" cy="12" r="0.9" fill="#3f3732" />
          </pattern>
        </defs>
        <rect width="360" height="170" fill="#1a1614" />
        <rect width="360" height="170" fill={`url(#${patternId})`} />
        <path d={pathD} fill="none" stroke="#ffcf9f" strokeOpacity="0.28" strokeWidth="6" strokeLinecap="round" />
        <path d={pathD} fill="none" stroke="#fffaf6" strokeOpacity="0.85" strokeWidth="2.2" strokeDasharray="5 5" strokeLinecap="round" />
        {share !== null && share > 0 && (
          <polyline
            fill="none"
            stroke="#ff8a1f"
            strokeWidth="3"
            strokeLinecap="round"
            points={points
              .slice(0, Math.max(2, Math.round(share * (points.length - 1)) + 1))
              .map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`)
              .join(' ')}
          />
        )}
        <circle cx={k.x} cy={k.y} r="6.5" fill="#ffc233" stroke="#1a1614" strokeWidth="2" />
        <circle cx={d.x} cy={d.y} r="6.5" fill={track.status === 'DELIVERED' ? '#7bd9a0' : '#fffaf6'} stroke="#1a1614" strokeWidth="2" />
      </svg>

      {tiffinPos && (
        <div
          className="track-tiffin-pin"
          data-testid="track-tiffin"
          data-share={share?.toFixed(3)}
          style={{ left: `${(tiffinPos[0] / 360) * 100}%`, top: `${(tiffinPos[1] / 170) * 100}%` }}
        >
          <TiffinMark moving={track.status === 'OUT_FOR_DELIVERY'} />
        </div>
      )}

      <div className="track-pin track-pin-kitchen" style={{ left: `${(k.x / 360) * 100}%`, top: `${(k.y / 170) * 100}%` }}>
        <span className="track-badge">{track.kitchen_name}</span>
        {cookingText && <span className="track-cook-pill">{cookingText}</span>}
      </div>

      <div className="track-pin track-pin-dest" style={{ left: `${(d.x / 360) * 100}%`, top: `${(d.y / 170) * 100}%` }}>
        <span className="track-badge">{destinationLabel}</span>
      </div>

      <div className="track-overlay-top">
        <span className="track-pill">{kmText}</span>
      </div>
      <div className="track-overlay-bottom">
        <span className="track-line-note">{t('Direct line, not the road. Simulated ride.')}</span>
      </div>
    </div>
  );
}
