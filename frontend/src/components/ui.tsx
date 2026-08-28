'use client';

import { ReactNode } from 'react';
import { useI18n } from '@/lib/i18n';

/* ------------------------------------------------------------------ */
/* Typography                                                          */

export function MicroLabel({ children }: { children: ReactNode }) {
  return <p className="label-micro">{children}</p>;
}

export function SectionHeading({
  eyebrow,
  title,
  sub,
}: {
  eyebrow?: string;
  title: string;
  sub?: string;
}) {
  return (
    <div className="mb-4">
      {eyebrow && <MicroLabel>{eyebrow}</MicroLabel>}
      <h2 className="text-lg font-bold tracking-tight text-charcoal-900 mt-0.5">{title}</h2>
      {sub && <p className="text-sm text-charcoal-500 mt-1">{sub}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Metrics                                                             */

export function Metric({
  label,
  value,
  sub,
  tone = 'default',
  size = 'md',
  onHero = false,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: 'default' | 'positive' | 'negative' | 'accent';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  onHero?: boolean;
}) {
  const labelCls = onHero ? 'label-micro-onhero' : 'label-micro-light';
  const toneCls = onHero
    ? tone === 'accent'
      ? 'text-gold-300'
      : tone === 'negative'
        ? 'text-red-300'
        : 'text-white'
    : tone === 'positive'
      ? 'text-leaf-600'
      : tone === 'negative'
        ? 'text-red-600'
        : tone === 'accent'
          ? 'text-gold-600'
          : 'text-charcoal-900';
  const sizeCls =
    size === 'xl'
      ? 'text-5xl md:text-6xl font-bold'
      : size === 'lg'
        ? 'text-3xl font-bold'
        : size === 'sm'
          ? 'text-base font-semibold'
          : 'text-xl font-semibold';
  return (
    <div>
      <p className={labelCls}>{label}</p>
      <p className={`${sizeCls} num mt-1 ${toneCls}`}>{value}</p>
      {sub && (
        <div className={`text-xs mt-0.5 ${onHero ? 'text-rice-200/60' : 'text-charcoal-400'}`}>{sub}</div>
      )}
    </div>
  );
}

export function Meter({
  value,
  max = 100,
  tone = 'forest',
  height = 'h-1.5',
}: {
  value: number;
  max?: number;
  tone?: 'forest' | 'gold' | 'red' | 'earth';
  height?: string;
}) {
  const pct = Math.max(2, Math.min(100, (value / Math.max(max, 1e-9)) * 100));
  const color =
    tone === 'gold' ? 'bg-gold-400' : tone === 'red' ? 'bg-red-500' : tone === 'earth' ? 'bg-earth-400' : 'bg-forest-500';
  return (
    <div className={`meter ${height}`} role="presentation">
      <div className={`meter-fill ${color}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

/**
 * Recommendation confidence — a composite of model sample depth and market-data
 * freshness (reduced when data is stale or estimated). NOT a probability of profit.
 */
export function ConfidenceRing({
  value,
  onHero = false,
}: {
  value: number;
  onHero?: boolean;
}) {
  const { t } = useI18n();
  const pct = Math.round(value * 100);
  const r = 26;
  const c = 2 * Math.PI * r;
  const stroke = pct >= 75 ? '#E5A83B' : pct >= 50 ? '#D7C6A4' : '#B91C1C';
  return (
    <div
      className="relative w-[76px] h-[76px] shrink-0"
      role="img"
      aria-label={`${t('confAria')} ${pct} percent`}
      title="Recommendation confidence — composite of model sample depth and market-data freshness; reduced when data is stale or estimated."
    >
      <svg viewBox="0 0 64 64" className="w-full h-full -rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" stroke={onHero ? 'rgba(244,241,232,0.18)' : 'rgba(17,21,26,0.08)'} strokeWidth="6" />
        <circle
          cx="32" cy="32" r={r} fill="none"
          stroke={stroke}
          strokeWidth="6" strokeLinecap="round"
          strokeDasharray={`${(c * value) / 100} ${c}`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={`num text-sm font-bold leading-none ${onHero ? 'text-white' : 'text-charcoal-900'}`}>{pct}%</span>
        <span className={`text-[9px] uppercase tracking-wider mt-0.5 ${onHero ? 'text-rice-200/70' : 'text-charcoal-400'}`}>
          {t('confidenceLabel')}
        </span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pills & chips                                                       */

export function TrendPill({ trend }: { trend: string }) {
  const map: Record<string, { cls: string; arrow: string }> = {
    rising: { cls: 'badge-good', arrow: '▲' },
    falling: { cls: 'badge-bad', arrow: '▼' },
    stable: { cls: 'badge-info', arrow: '◆' },
  };
  const t = map[trend] ?? { cls: '', arrow: '' };
  return (
    <span className={`badge capitalize ${t.cls}`}>
      {t.arrow} {trend}
    </span>
  );
}

export function RiskPill({ risk }: { risk: string }) {
  const { t } = useI18n();
  const cls = risk === 'low' ? 'badge-good' : risk === 'medium' ? 'badge-warn' : risk === 'high' ? 'badge-bad' : '';
  return (
    <span className={`badge capitalize ${cls}`}>
      {t('risk')} · {risk}
    </span>
  );
}

export function StatusPill({ status, onHero = false }: { status: string; onHero?: boolean }) {
  const s = String(status).replace('_', ' ');
  const cls = onHero
    ? 'badge-onhero'
    : ['delivered', 'accepted', 'confirmed', 'fulfilled'].includes(status)
      ? 'badge-good'
      : ['pending', 'assigned', 'processing', 'open', 'pickup'].includes(status)
        ? 'badge-warn'
        : ['cancelled', 'declined'].includes(status)
          ? 'badge-bad'
          : 'badge-info';
  return <span className={`badge capitalize ${cls}`}>{s}</span>;
}

/* ------------------------------------------------------------------ */
/* Honest definitions (mirroring backend semantics)                    */

export function InfoHint({ text, dark = false }: { text: string; dark?: boolean }) {
  const { t } = useI18n();
  return (
    <span className="relative inline-flex group align-baseline" tabIndex={0}>
      <button
        type="button"
        aria-label={t('whatDoesThisMean')}
        className={`w-4 h-4 rounded-full border text-[10px] leading-none grid place-items-center transition-colors focus:outline-none ${
          dark
            ? 'border-rice-200/40 text-rice-200/80 hover:text-white hover:border-white'
            : 'border-charcoal-300 text-charcoal-400 hover:text-charcoal-700 hover:border-charcoal-500'
        }`}
      >
        ?
      </button>
      <span
        role="tooltip"
        className="pointer-events-none absolute left-1/2 bottom-full z-30 mb-2 w-72 -translate-x-1/2 rounded-lg border border-charcoal-900/10 bg-white px-3 py-2.5 text-xs font-normal normal-case tracking-normal text-charcoal-600 opacity-0 shadow-lift transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
      >
        {text}
      </span>
    </span>
  );
}

export const DEMAND_HINT =
  'Demand index (0–100): derived from recent crop arrivals at this market and their trend — higher values indicate stronger recent buyer activity.';
export const CONFIDENCE_HINT =
  'Recommendation confidence is a composite of forecast sample depth and market-data freshness. It is deliberately reduced when price data is older than 10 days or had to be estimated.';

/* ------------------------------------------------------------------ */
/* States                                                              */

export function AnalyzingPanel({ active, steps }: { active: boolean; steps: string[] }) {
  const { t } = useI18n();
  if (!active) return null;
  return (
    <div className="panel-intel p-5 animate-rise" aria-live="polite" aria-busy="true">
      <div className="flex items-center gap-2.5">
        <span className="inline-block w-2 h-2 rounded-full bg-gold-400 animate-pulse" />
        <p className="label-micro !text-gold-700">{t('analyzing')}</p>
      </div>
      <ul className="mt-3 space-y-1.5">
        {steps.map((s) => (
          <li key={s} className="flex items-center gap-2.5 text-sm text-charcoal-600">
            <span className="w-1 h-1 rounded-full bg-gold-500/70" />
            {s}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function EmptyState({
  title,
  why,
  action,
}: {
  title: string;
  why?: string;
  action?: ReactNode;
}) {
  return (
    <div className="card border-dashed border-charcoal-300 flex flex-col items-start gap-2">
      <p className="font-semibold text-charcoal-800">{title}</p>
      {why && <p className="text-sm text-charcoal-500">{why}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <div className="card border-red-200 bg-red-50/70" role="alert">
      <p className="font-semibold text-red-700">{t('somethingWentWrong')}</p>
      <p className="text-sm text-charcoal-600 mt-1">{message}</p>
      {onRetry && (
        <button className="btn-secondary mt-3 text-sm" onClick={onRetry}>
          {t('retry')}
        </button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Money waterfall (price → deductions → net)                          */

export function NetWaterfall({
  rows,
  net,
  netLabel,
}: {
  rows: { label: string; amount: number; kind: 'plus' | 'minus'; note?: string }[];
  net: number;
  netLabel?: string;
}) {
  const { t } = useI18n();
  const label = netLabel ?? t('netRealizationTerm');
  const fmt = (n: number) =>
    `₹${Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: n % 1 ? 2 : 0 })}`;
  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <div key={r.label} className="flex items-baseline justify-between gap-3">
          <span className="text-sm text-charcoal-500">
            {r.label}
            {r.note && <span className="text-charcoal-400"> · {r.note}</span>}
          </span>
          <span className={`num text-sm font-bold ${r.kind === 'plus' ? 'text-leaf-600' : 'text-red-600'}`}>
            {r.kind === 'plus' ? '+' : '−'}
            {fmt(r.amount)}
          </span>
        </div>
      ))}
      <div className="flex items-baseline justify-between gap-3 pt-2.5 border-t border-charcoal-900/10">
        <span className="label-micro">{label}</span>
        <span className="num text-2xl font-bold text-forest-600">{fmt(net)}</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Order stage timeline                                                */

const ORDER_STAGES = [
  { key: 'pending', labelKey: 'orderPlaced' },
  { key: 'confirmed', labelKey: 'orderConfirmed2' },
  { key: 'processing', labelKey: 'supplyAggregated' },
  { key: 'pickup', labelKey: 'pickupScheduled' },
  { key: 'in_transit', labelKey: 'inTransit' },
  { key: 'delivered', labelKey: 'delivered' },
];

export function OrderTimeline({ status }: { status: string }) {
  const { t } = useI18n();
  if (String(status).toLowerCase() === 'cancelled') {
    return <span className="badge badge-bad">{t('cancelled')}</span>;
  }
  const idx = ORDER_STAGES.findIndex((s) => s.key === status);
  const activeIdx = idx >= 0 ? idx : 0;
  return (
    <ol
      className="flex items-stretch overflow-x-auto py-1"
      aria-label={`${t('intentOrderStatus')}: ${t(ORDER_STAGES[activeIdx].labelKey)}`}
    >
      {ORDER_STAGES.map((s, i) => {
        const done = i < activeIdx;
        const current = i === activeIdx;
        return (
          <li key={s.key} className="flex items-center min-w-fit">
            <div className="flex flex-col items-center gap-1.5 px-2">
              <span
                className={`grid place-items-center w-5 h-5 rounded-full border text-[10px] font-bold ${
                  done
                    ? 'bg-leaf-100 border-leaf-400 text-leaf-700'
                    : current
                      ? 'bg-forest-600 text-white border-forest-600 shadow-panel'
                      : 'border-charcoal-200 text-charcoal-300'
                }`}
                aria-current={current ? 'step' : undefined}
              >
                {done ? '✓' : i + 1}
              </span>
              <span
                className={`text-[10px] whitespace-nowrap ${
                  current ? 'text-forest-700 font-bold' : done ? 'text-charcoal-500' : 'text-charcoal-300'
                }`}
              >
                {t(s.labelKey)}
              </span>
            </div>
            {i < ORDER_STAGES.length - 1 && (
              <span className={`block w-6 h-px mb-5 ${done ? 'bg-leaf-400' : 'bg-charcoal-200'}`} />
            )}
          </li>
        );
      })}
    </ol>
  );
}
