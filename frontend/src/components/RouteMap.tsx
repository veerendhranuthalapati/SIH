'use client';

import { useMemo, useState } from 'react';

export interface MapStop {
  name: string;
  latitude?: number | null;
  longitude?: number | null;
  type: 'depot' | 'pickup' | 'destination';
  sequence?: number;
  vehicle_id?: number;
  quantity_kg?: number;
}

const VEHICLE_COLORS = ['#2563eb', '#16a34a', '#d97706', '#9333ea', '#dc2626', '#0891b2'];

interface Props {
  stops: MapStop[];
  height?: number;
}

function hasCoords(s: MapStop) {
  return typeof s.latitude === 'number' && typeof s.longitude === 'number';
}

/**
 * Deterministic mock-map renderer (pure SVG, no external calls).
 * If NEXT_PUBLIC_MAPBOX_TOKEN is set, a Mapbox static image is layered
 * underneath; any load failure silently falls back to the grid background.
 * This is route planning visualization only — not live GPS tracking.
 */
export default function RouteMap({ stops, height = 340 }: Props) {
  const [mapboxFailed, setMapboxFailed] = useState(false);
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;

  const pts = stops.filter(hasCoords);
  const usable = pts.length >= 2;

  const geo = useMemo(() => {
    if (!usable) return null;
    const lats = pts.map((p) => p.latitude!);
    const lngs = pts.map((p) => p.longitude!);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
    const padLat = Math.max((maxLat - minLat) * 0.15, 0.05);
    const padLng = Math.max((maxLng - minLng) * 0.15, 0.05);
    return { minLat: minLat - padLat, maxLat: maxLat + padLat, minLng: minLng - padLng, maxLng: maxLng + padLng };
  }, [stops]);

  const W = 640, H = height;
  const project = (s: MapStop) => {
    if (!geo) return { x: 0, y: 0 };
    const x = ((s.longitude! - geo.minLng) / (geo.maxLng - geo.minLng)) * (W - 80) + 40;
    const y = H - 40 - ((s.latitude! - geo.minLat) / (geo.maxLat - geo.minLat)) * (H - 80);
    return { x, y };
  };

  const byVehicle = useMemo(() => {
    const groups = new Map<number, MapStop[]>();
    for (const s of pts) {
      const v = s.vehicle_id ?? 1;
      if (!groups.has(v)) groups.set(v, []);
      groups.get(v)!.push(s);
    }
    for (const g of groups.values()) g.sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0));
    return [...groups.entries()].sort((a, b) => a[0] - b[0]);
  }, [stops]);

  const mapboxUrl = token && geo && !mapboxFailed
    ? `https://api.mapbox.com/styles/v1/mapbox/streets-v12/static/[` +
      byVehicle.map(([, group]) =>
        `path+4+${VEHICLE_COLORS[(group[0].vehicle_id ?? 1) % VEHICLE_COLORS.length].replace('#', '')}-1(` +
        group.map((s) => `${s.longitude!.toFixed(5)},${s.latitude!.toFixed(5)}`).join(',') + `)`
      ).join(',') +
      `]/${((geo.minLng + geo.maxLng) / 2).toFixed(4)},${((geo.minLat + geo.maxLat) / 2).toFixed(4)},7/${W}x${H}@2x?access_token=${token}&attribution=false&logo=false`
    : null;

  if (!usable) {
    return (
      <div className="rounded-lg border bg-gray-50 flex items-center justify-center text-sm text-gray-500" style={{ height }}>
        Pickup coordinates unavailable — cannot draw route map.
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
            {Array.from({ length: 8 }, (_, i) => (
              <line key={`v${i}`} x1={(W / 8) * i} y1={0} x2={(W / 8) * i} y2={H} stroke="#cbd5e1" strokeWidth={1} />
            ))}
            {Array.from({ length: 5 }, (_, i) => (
              <line key={`h${i}`} x1={0} y1={(H / 5) * i} x2={W} y2={(H / 5) * i} stroke="#cbd5e1" strokeWidth={1} />
            ))}
          </g>
        )}

        {byVehicle.map(([vid, group]) => {
          const color = VEHICLE_COLORS[vid % VEHICLE_COLORS.length];
          const path = group.map(project).map((p) => `${p.x},${p.y}`).join(' ');
          return (
            <g key={vid}>
              <polyline points={path} fill="none" stroke={color} strokeWidth={3} strokeDasharray="8 5" strokeLinecap="round" opacity={0.85} />
              {group.slice(0, -1).map((s, i) => {
                const a = project(s), b = project(group[i + 1]);
                const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
                const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
                return (
                  <polygon
                    key={`${vid}-${i}`}
                    points="0,-6 10,0 0,6"
                    fill={color}
                    transform={`translate(${mx},${my}) rotate(${angle})`}
                  />
                );
              })}
            </g>
          );
        })}

        {pts.map((s, i) => {
          const p = project(s);
          const color = VEHICLE_COLORS[(s.vehicle_id ?? 1) % VEHICLE_COLORS.length];
          if (s.type === 'depot') {
            return (
              <g key={`d${i}`}>
                <rect x={p.x - 9} y={p.y - 9} width={18} height={18} rx={3} fill="#334155" />
                <text x={p.x} y={p.y + 4} textAnchor="middle" fontSize={11} fill="#fff" fontWeight="bold">H</text>
                <text x={p.x} y={p.y + 24} textAnchor="middle" fontSize={11} fill="#334155">{s.name}</text>
              </g>
            );
          }
          if (s.type === 'destination') {
            return (
              <g key={`f${i}`}>
                <circle cx={p.x} cy={p.y} r={11} fill="#dc2626" />
                <text x={p.x} y={p.y + 4} textAnchor="middle" fontSize={12} fill="#fff" fontWeight="bold">D</text>
                <text x={p.x} y={p.y + 26} textAnchor="middle" fontSize={11} fill="#7f1d1d">{s.name}</text>
              </g>
            );
          }
          return (
            <g key={`p${i}`}>
              <circle cx={p.x} cy={p.y} r={11} fill={color} />
              <text x={p.x} y={p.y + 4} textAnchor="middle" fontSize={11} fill="#fff" fontWeight="bold">
                {s.sequence ?? ''}
              </text>
              <text x={p.x} y={p.y + 26} textAnchor="middle" fontSize={10} fill="#334155">
                {s.name}{s.quantity_kg ? ` (${Math.round(s.quantity_kg)}kg)` : ''}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="absolute bottom-2 left-2 flex gap-3 text-xs bg-white/85 rounded px-2 py-1">
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-slate-700 inline-block" />Hub</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-blue-600 inline-block" />Pickup</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-red-600 inline-block" />Destination</span>
      </div>
      <div className="absolute top-2 right-2 text-[10px] bg-white/85 rounded px-2 py-1 text-gray-500">
        Route planning estimate — no live GPS tracking
      </div>
    </div>
  );
}
