'use client';

import { useMemo, useState } from 'react';

export interface MarketPoint {
  name: string;
  city: string;
  latitude: number;
  longitude: number;
  net_realization_per_kg: number;
  expected_price_per_kg: number;
  distance_km: number;
  rank?: number;
  is_best?: boolean;
}

interface Props {
  origin: { latitude: number; longitude: number; label: string } | null;
  markets: MarketPoint[];
  height?: number;
  /** City currently highlighted from the ranking list (card ↔ map linkage). */
  activeCity?: string | null;
  /** Called when a market marker is clicked (map ↔ card linkage). */
  onSelectCity?: (city: string) => void;
}

/**
 * Regional market map (pure SVG, deterministic, offline).
 * If NEXT_PUBLIC_MAPBOX_TOKEN is set, a static Mapbox image is layered
 * underneath; any load failure falls back to the grid background.
 * Shows candidate markets with expected net realization, price and distance.
 */
export default function MarketMap({ origin, markets, height = 360, activeCity, onSelectCity }: Props) {
  const [mapboxFailed, setMapboxFailed] = useState(false);
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;

  const pts = markets.filter(
    (m) => typeof m.latitude === 'number' && typeof m.longitude === 'number' && isFinite(m.latitude) && isFinite(m.longitude),
  );
  const all = origin ? [...pts, { latitude: origin.latitude, longitude: origin.longitude }] : pts;
  const usable = all.length >= 2;

  const geo = useMemo(() => {
    if (!usable) return null;
    const lats = all.map((p) => p.latitude);
    const lngs = all.map((p) => p.longitude);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
    const padLat = Math.max((maxLat - minLat) * 0.18, 0.3);
    const padLng = Math.max((maxLng - minLng) * 0.18, 0.3);
    return { minLat: minLat - padLat, maxLat: maxLat + padLat, minLng: minLng - padLng, maxLng: maxLng + padLng };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [origin, markets]);

  const W = 680, H = height;
  const project = (lat: number, lon: number) => {
    if (!geo) return { x: 0, y: 0 };
    const x = ((lon - geo.minLng) / (geo.maxLng - geo.minLng)) * (W - 120) + 60;
    const y = H - 46 - ((lat - geo.minLat) / (geo.maxLat - geo.minLat)) * (H - 90);
    return { x, y };
  };

  const center = geo
    ? `${((geo.minLng + geo.maxLng) / 2).toFixed(4)},${((geo.minLat + geo.maxLat) / 2).toFixed(4)},6`
    : '';

  const mapboxUrl =
    token && geo && !mapboxFailed && origin
      ? `https://api.mapbox.com/styles/v1/mapbox/streets-v12/static/${center}/${W}x${H}@2x?access_token=${token}&attribution=false&logo=false`
      : null;

  if (!usable) {
    return (
      <div className="rounded-lg border bg-gray-50 flex flex-col items-center justify-center text-sm text-gray-500 gap-1" style={{ height }}>
        <span>Map unavailable — market coordinates missing.</span>
        <span className="text-xs text-gray-400">Market details are still shown in the comparison table below.</span>
      </div>
    );
  }

  return (
    <div className="relative rounded-lg overflow-hidden border bg-slate-50" style={{ height }}>
      {mapboxUrl && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={mapboxUrl}
          alt=""
          className="absolute inset-0 w-full h-full object-cover"
          onError={() => setMapboxFailed(true)}
        />
      )}
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 w-full h-full">
        {!mapboxUrl && (
          <g opacity={0.35}>
            {Array.from({ length: 9 }, (_, i) => (
              <line key={`v${i}`} x1={(W / 9) * i} y1={0} x2={(W / 9) * i} y2={H} stroke="#cbd5e1" strokeWidth={1} />
            ))}
            {Array.from({ length: 6 }, (_, i) => (
              <line key={`h${i}`} x1={0} y1={(H / 6) * i} x2={W} y2={(H / 6) * i} stroke="#cbd5e1" strokeWidth={1} />
            ))}
          </g>
        )}

        {origin && (() => {
          const o = project(origin.latitude, origin.longitude);
          return (
            <g>
              {pts.map((m, i) => {
                const p = project(m.latitude, m.longitude);
                return (
                  <line
                    key={`l${i}`}
                    x1={o.x} y1={o.y} x2={p.x} y2={p.y}
                    stroke="#94a3b8" strokeWidth={m.is_best ? 2.5 : 1.2}
                    strokeDasharray={m.is_best ? '' : '5 4'}
                    opacity={m.is_best ? 0.9 : 0.55}
                  />
                );
              })}
              <rect x={o.x - 11} y={o.y - 11} width={22} height={22} rx={4} fill="#334155" />
              <text x={o.x} y={o.y + 4} textAnchor="middle" fontSize={12} fill="#fff" fontWeight="bold">F</text>
              <text x={o.x} y={o.y + 28} textAnchor="middle" fontSize={11} fill="#334155" fontWeight="bold">{origin.label}</text>
            </g>
          );
        })()}

        {pts.map((m, i) => {
          const p = project(m.latitude, m.longitude);
          const color = m.is_best ? '#387A4A' : '#D2901F';
          const active = activeCity != null && m.city === activeCity;
          return (
            <g
              key={`m${i}`}
              onClick={onSelectCity ? () => onSelectCity(m.city) : undefined}
              style={onSelectCity ? { cursor: 'pointer' } : undefined}
            >
              {active && <circle cx={p.x} cy={p.y} r={21} fill="none" stroke="#11151A" strokeWidth={2.5} opacity={0.85} />}
              <circle cx={p.x} cy={p.y} r={active ? 16 : 13} fill={color} stroke="#fff" strokeWidth={2} />
              <text x={p.x} y={p.y + 4} textAnchor="middle" fontSize={11} fill="#fff" fontWeight="bold">
                {m.rank ?? ''}
              </text>
              <g transform={`translate(${p.x}, ${p.y + 20})`}>
                <rect x={-52} y={-10} width={104} height={30} rx={5} fill="#ffffff" opacity={active ? 0.98 : 0.92} stroke={active ? '#11151A' : '#e2e8f0'} strokeWidth={active ? 1.6 : 1} />
                <text x={0} y={1} textAnchor="middle" fontSize={10} fill="#1e293b" fontWeight="bold">{m.city}</text>
                <text x={0} y={13} textAnchor="middle" fontSize={9} fill="#475569">
                  ₹{m.net_realization_per_kg}/kg net · ₹{m.expected_price_per_kg} · {Math.round(m.distance_km)}km
                </text>
              </g>
            </g>
          );
        })}
      </svg>

      <div className="absolute bottom-2 left-2 flex gap-3 text-xs bg-white/85 rounded px-2 py-1">
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-charcoal-800 inline-block" />Your farm</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full inline-block" style={{ background: '#387A4A' }} />Best market</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full inline-block" style={{ background: '#D2901F' }} />Alternative</span>
      </div>
      <div className="absolute top-2 right-2 text-[10px] bg-white/85 rounded px-2 py-1 text-gray-500">
        Estimated distances — straight line, not road distance
      </div>
    </div>
  );
}
