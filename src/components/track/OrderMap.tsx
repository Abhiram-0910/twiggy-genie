'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { useWords } from '@/components/lib/use-language';
import { statusWords } from '@/components/lib/words';
import type { Order, OrderStatus } from '@/contract';
import { FallbackMap } from './FallbackMap';
import { tiffinShare } from './geometry';
import type { useTrack } from './use-track';

const TileMap = dynamic(() => import('./TileMap'), { ssr: false });

type OrderMapProps = {
  order: Order;
  trackState: ReturnType<typeof useTrack>;
  compact?: boolean;
};

/**
 * Shows the order's route and why it takes that many minutes: MapLibre + OpenFreeMap when available,
 * or our own dark drawing after 5s / missing WebGL / Save-Data / reduced motion.
 */
export function OrderMap({ order, trackState, compact = false }: OrderMapProps) {
  const { account } = useTheDesk();
  const t = useWords();
  const { track, fallbackReason, triggerTileFallback } = trackState;
  const [spoken, setSpoken] = useState<{ orderId: string; status: OrderStatus; text: string } | null>(null);

  const trackOrderId = track?.order_id ?? null;
  const trackStatus = track?.status ?? null;
  const trackHasPlaces = Boolean(track?.places);
  const trackKm = track?.km_left ?? 0;
  const trackMin = track?.minutes_left ?? 0;

  // Screen reader: one sentence with status, km, and minutes left, spoken only when status changes.
  useEffect(() => {
    if (!trackOrderId || !trackStatus || !trackHasPlaces || trackStatus === 'CANCELLED') return;
    const statusText = statusWords(trackStatus, t).word;
    const text = t('{status}: {km} km, {minutes} min left.', { status: statusText, km: trackKm, minutes: trackMin });
    const timer = setTimeout(() => {
      setSpoken((prev) => {
        if (prev && prev.orderId === trackOrderId && prev.status === trackStatus) return prev;
        return { orderId: trackOrderId, status: trackStatus, text };
      });
    }, 0);
    return () => clearTimeout(timer);
    // Intentionally announce only on status or order change, never on continuous minute/km countdown ticks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackOrderId, trackStatus, trackHasPlaces, t]);

  if (!track || !track.places || order.status === 'CANCELLED' || track.status === 'CANCELLED') {
    return null;
  }

  const city = account.profile?.city;
  const destinationLabel =
    track.measured_to === 'city_middle'
      ? city
        ? t('Middle of {city}', { city })
        : t('City middle')
      : t('You');

  const prepTotal = track.prep_minutes;
  const travelTotal = track.travel_minutes;
  const etaTotal = Math.max(1, track.eta_minutes);
  const prepShare = prepTotal / etaTotal;
  const travelShare = travelTotal / etaTotal;
  const prepRemaining = 1 - track.cooked;
  const wayRemaining = track.status === 'DELIVERED' ? 0 : track.on_the_way === null ? 1 : 1 - track.on_the_way;
  const prepLeft = track.prep_minutes_left ?? prepTotal;
  const travelLeft = track.travel_minutes_left ?? travelTotal;
  const kmLeft = track.km_left ?? track.distance_km;
  const shownMinutes = Math.max(1, Math.round(track.shown_seconds / 60));
  const useFallback = fallbackReason !== 'none';
  const share = tiffinShare(track);
  const spokenLine = spoken && spoken.orderId === track.order_id ? spoken.text : '';

  return (
    <section
      className={`track-card ${compact ? 'compact' : ''}`}
      aria-label={t('Order route map')}
      data-status={track.status}
      data-share={share === null ? '' : share.toFixed(3)}
    >
      <p className="vh" role="status" aria-live="polite">{spokenLine}</p>

      <div className="track-stage">
        {useFallback ? (
          <FallbackMap track={track} destinationLabel={destinationLabel} />
        ) : (
          <TileMap track={track} destinationLabel={destinationLabel} onFallback={triggerTileFallback} />
        )}
      </div>

      <div className="track-why">
        <div className="track-why-head">
          <b>{t('Why {minutes} minutes', { minutes: track.eta_minutes })}</b>
          <span className="soft">{t('Shown faster than real life: {eta} minutes in {shown}.', { eta: track.eta_minutes, shown: shownMinutes })}</span>
        </div>

        <div className="track-bar" aria-hidden="true">
          <div className="track-seg track-seg-cook" style={{ flexGrow: prepShare }}>
            <i style={{ transform: `scaleX(${Math.max(0, Math.min(1, prepRemaining))})` }} />
          </div>
          <div className="track-seg track-seg-way" style={{ flexGrow: travelShare }}>
            <i style={{ transform: `scaleX(${Math.max(0, Math.min(1, wayRemaining))})` }} />
          </div>
        </div>

        <div className="track-parts">
          <span>{t('{minutes} min cooking', { minutes: prepLeft })}</span>
          <span>{t('{minutes} min on the way, {km} km', { minutes: travelLeft, km: kmLeft })}</span>
        </div>
      </div>
    </section>
  );
}
