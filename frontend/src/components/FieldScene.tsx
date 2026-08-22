'use client';

import { ReactNode } from 'react';

/**
 * Deterministic cinematic farmland scene — pure SVG, offline-safe.
 * Stylized aerial field strips at golden hour. Used for narrative (Mode A)
 * surfaces and as a subtle texture behind decision heroes (Mode B).
 * No external images, no randomness: renders identically every time.
 */
export function FieldScene({
  variant = 'sunrise',
  className = '',
}: {
  variant?: 'sunrise' | 'dawn' | 'day';
  className?: string;
}) {
  const skies: Record<string, [string, string, string]> = {
    sunrise: ['#2A1E14', '#7A4A21', '#D2901F'],
    dawn: ['#101B16', '#1F3A2C', '#5FAF72'],
    day: ['#132018', '#2C5238', '#88B39B'],
  };
  const sky = skies[variant] ?? skies.sunrise;

  // Deterministic strip layout — receding field rows toward the horizon
  const strips = Array.from({ length: 14 }, (_, i) => {
    const t = i / 13;
    return { y: 62 + Math.pow(t, 1.6) * 38, h: 1 + Math.pow(t, 1.9) * 9 };
  });
  const hues = ['#12372A', '#17452F', '#1B4E36', '#21593F', '#2C6247', '#38704F', '#47795A', '#558364'];

  return (
    <svg
      viewBox="0 0 800 450"
      preserveAspectRatio="xMidYMid slice"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`sky-${variant}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={sky[0]} />
          <stop offset="62%" stopColor={sky[1]} />
          <stop offset="100%" stopColor={sky[2]} />
        </linearGradient>
        <radialGradient id={`sun-${variant}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#F6E0B4" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#E5A83B" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#E5A83B" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`haze-${variant}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#D7C6A4" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#D7C6A4" stopOpacity="0" />
        </linearGradient>
      </defs>

      <rect width="800" height="450" fill={`url(#sky-${variant})`} />

      {/* Sun glow on horizon */}
      <circle cx="560" cy="64" r="150" fill={`url(#sun-${variant})`} />
      <circle cx="560" cy="64" r="26" fill="#F6DFB4" opacity="0.85" />

      {/* Distant treeline */}
      <path d="M0 60 Q90 48 170 58 T340 56 T520 60 T700 54 T800 58 L800 66 L0 66 Z" fill="#0A231B" opacity="0.85" />

      {/* Field strips converging toward horizon */}
      <g>
        {strips.map((s, i) => (
          <rect key={i} x="-20" y={s.y} width="840" height={s.h} fill={hues[i % hues.length]} />
        ))}
      </g>

      {/* Hedgerows / access roads between strips */}
      <g stroke="#0A231B" strokeWidth="0.7" opacity="0.5">
        {strips.slice(0, -1).map((s) => (
          <line key={`r${s.y}`} x1="-20" y1={s.y - 0.6} x2="820" y2={s.y - 0.6} />
        ))}
      </g>

      {/* Perspective crop rows fanning from bottom center */}
      <g stroke="#0E2C21" strokeWidth="1.1" opacity="0.35">
        {Array.from({ length: 22 }, (_, i) => (
          <line
            key={`c${i}`}
            x1={400 + (i - 11) * 14}
            y1="100"
            x2={400 + (i - 11) * 130}
            y2="450"
          />
        ))}
      </g>

      {/* Atmospheric haze over the horizon */}
      <rect y="58" width="800" height="34" fill={`url(#haze-${variant})`} />
      <rect width="800" height="450" fill="#11151A" opacity="0.12" />
    </svg>
  );
}

/**
 * Narrative hero wrapper — scene behind, content in front with a readable
 * gradient scrim so typography always passes contrast.
 */
export function SceneHero({
  children,
  variant = 'sunrise',
  className = '',
  scrim = 'rgba(6,23,17,0.72)',
}: {
  children: ReactNode;
  variant?: 'sunrise' | 'dawn' | 'day';
  className?: string;
  scrim?: string;
}) {
  return (
    <section className={`scene ${className}`}>
      <FieldScene variant={variant} className="absolute inset-0 w-full h-full" />
      <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, ${scrim}, rgba(6,23,17,0.86))` }} />
      <div className="relative">{children}</div>
    </section>
  );
}

/**
 * Cinematic full-viewport aerial farmland for narrative surfaces.
 * Golden-hour sky, distant treeline, receding crop strips with irrigation
 * lines, a winding farm road, atmospheric haze and a soft vignette.
 * Pure deterministic SVG: renders identically offline, zero dependencies.
 */
export function FarmLandscape({ className = '' }: { className?: string }) {
  const W = 1600;
  const H = 900;

  // Receding field bands toward the horizon (~28% height)
  const strips = Array.from({ length: 16 }, (_, i) => {
    const t = i / 15;
    return { y: 252 + Math.pow(t, 1.55) * (H - 252), h: 2 + Math.pow(t, 1.85) * 26 };
  });
  // Left-biased field hues (deeper forest on the left, warmer toward sun side)
  const fieldHues = ['#12372A', '#16412E', '#1B4A34', '#21553B', '#276043', '#2F6A4B', '#38744F', '#437D57'];
  const warmHues = ['#3E6B45', '#4A7550', '#587E58', '#68875F'];

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid slice"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="fl-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#241A10" />
          <stop offset="38%" stopColor="#5C3A1C" />
          <stop offset="66%" stopColor="#A96A26" />
          <stop offset="100%" stopColor="#D2901F" />
        </linearGradient>
        <radialGradient id="fl-sun" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FBEED2" stopOpacity="0.95" />
          <stop offset="40%" stopColor="#E5A83B" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#E5A83B" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="fl-ground-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0A231B" />
          <stop offset="18%" stopColor="#12372A" />
          <stop offset="100%" stopColor="#0C2A20" />
        </linearGradient>
        <linearGradient id="fl-haze" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#E8DCC4" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#E8DCC4" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="fl-vignette" cx="42%" cy="46%" r="85%">
          <stop offset="0%" stopColor="#000000" stopOpacity="0" />
          <stop offset="62%" stopColor="#000000" stopOpacity="0" />
          <stop offset="100%" stopColor="#061711" stopOpacity="0.55" />
        </radialGradient>
      </defs>

      {/* Sky */}
      <rect width={W} height={260} fill="url(#fl-sky)" />

      {/* Low sun with wide bloom */}
      <circle cx={W * 0.68} cy={186} r={300} fill="url(#fl-sun)" />
      <circle cx={W * 0.68} cy={190} r={40} fill="#F6DFB4" opacity="0.9" />
      <circle cx={W * 0.68} cy={192} r={22} fill="#FBF0DA" opacity="0.95" />

      {/* Cloud streaks catching light */}
      <g stroke="#F6DFB4" strokeLinecap="round" opacity="0.22">
        <line x1={W * 0.30} y1={92} x2={W * 0.52} y2={86} strokeWidth={5} />
        <line x1={W * 0.55} y1={130} x2={W * 0.83} y2={124} strokeWidth={7} />
        <line x1={W * 0.14} y1={150} x2={W * 0.36} y2={146} strokeWidth={4} />
      </g>

      {/* Distant treeline */}
      <path
        d={`M0 244 Q120 228 240 240 T480 234 T720 242 T960 230 T1200 240 T1440 232 L${W} 238 L${W} 264 L0 264 Z`}
        fill="#081D15"
        opacity="0.95"
      />

      {/* Ground plane */}
      <rect y={256} width={W} height={H - 256} fill="url(#fl-ground-fade)" />

      {/* Field strips */}
      <g>
        {strips.map((s, i) => (
          <rect key={i} x="-40" y={s.y} width={W + 80} height={s.h + 1} fill={fieldHues[i % fieldHues.length]} />
        ))}
        {/* Warmer catch-light strips on the sun side */}
        {strips.slice(4).map((s, i) => (
          <rect
            key={`w${i}`}
            x={W * 0.55}
            y={s.y}
            width={W * 0.5}
            height={(s.h || 2) * 0.65}
            fill={warmHues[i % warmHues.length]}
            opacity="0.35"
          />
        ))}
      </g>

      {/* Irrigation / access lines running with the strips */}
      <g stroke="#D7C6A4" strokeWidth="1.1" opacity="0.16">
        {strips.slice(2).map((s) => (
          <line key={`ir${s.y}`} x1="-40" y1={s.y - s.h * 0.28} x2={W + 40} y2={s.y - s.h * 0.28} />
        ))}
      </g>

      {/* Perspective crop rows */}
      <g stroke="#081D15" strokeWidth="1.4" opacity="0.32">
        {Array.from({ length: 30 }, (_, i) => (
          <line
            key={`cr${i}`}
            x1={W * 0.46 + (i - 15) * 26}
            y1={268}
            x2={W * 0.46 + (i - 15) * 320}
            y2={H}
          />
        ))}
      </g>

      {/* Winding rural road from horizon to bottom-left */}
      <path
        d={`M ${W * 0.60} 258
            C ${W * 0.52} 330, ${W * 0.70} 380, ${W * 0.52} 460
            C ${W * 0.36} 540, ${W * 0.16} 600, ${W * 0.10} 700
            C ${W * 0.07} 780, ${W * 0.12} 850, ${W * 0.09} ${H}`}
        fill="none"
        stroke="#C6AD82"
        strokeWidth="13"
        strokeLinecap="round"
        opacity="0.6"
      />
      <path
        d={`M ${W * 0.60} 258
            C ${W * 0.52} 330, ${W * 0.70} 380, ${W * 0.52} 460
            C ${W * 0.36} 540, ${W * 0.16} 600, ${W * 0.10} 700
            C ${W * 0.07} 780, ${W * 0.12} 850, ${W * 0.09} ${H}`}
        fill="none"
        stroke="#E8DCC4"
        strokeWidth="2.5"
        strokeDasharray="16 14"
        opacity="0.5"
      />

      {/* Isolated trees along fields */}
      <g fill="#081D15">
        {[[W * 0.22, 300, 7], [W * 0.265, 316, 5], [W * 0.79, 296, 8], [W * 0.83, 318, 6], [W * 0.19, 420, 9], [W * 0.87, 430, 7]].map(
          ([x, y, r], i) => (
            <circle key={i} cx={x} cy={y} r={r} />
          ),
        )}
      </g>

      {/* Atmospheric haze at the horizon */}
      <rect y={236} width={W} height={64} fill="url(#fl-haze)" />

      {/* Cinematic vignette */}
      <rect width={W} height={H} fill="url(#fl-vignette)" />
    </svg>
  );
}
