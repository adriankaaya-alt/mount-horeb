import React from 'react';
import { AlertCircle, CheckCircle2, Clock, X } from 'lucide-react';
import { RATING_LABEL_MAP, RATING_SCALE, type Lang } from '../shared/constants.ts';

export function formatTSh(amount: number | string | null | undefined): string {
  const n = Number(amount ?? 0);
  if (!Number.isFinite(n)) return 'TSh 0';
  return `TSh ${Math.round(n).toLocaleString('en-US')}`;
}

export function MountHorebMark({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="29" stroke="currentColor" strokeWidth="1.5" opacity="0.22" />
      <path d="M32 11V33" stroke="#9A7B3E" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M24 19H40" stroke="#9A7B3E" strokeWidth="2.2" strokeLinecap="round" />
      <path
        d="M11 46L24 29L32 39L39 30L53 46H11Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M18 51H46" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.45" />
    </svg>
  );
}

export function StatusText({ status, label }: { status: string; label?: string }) {
  const lower = status.toLowerCase();
  let cls = 'text-[#54635B]';
  let icon: React.ReactNode = null;
  if (['active', 'imeidhinishwa', 'approved', 'reconciled', 'completed', 'verified'].includes(lower)) {
    cls = 'text-[#1E6B47] font-medium';
    icon = <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />;
  } else if (['pending', 'inasubiri', 'ongoing', 'scheduled', 'follow_up_needed'].includes(lower)) {
    cls = 'text-[#9A6316] font-medium';
    icon = <Clock className="w-3.5 h-3.5 shrink-0" />;
  } else if (['rejected', 'imekataliwa', 'suspended', 'discrepancy', 'cancelled'].includes(lower)) {
    cls = 'text-[#A62E2E] font-medium';
    icon = <AlertCircle className="w-3.5 h-3.5 shrink-0" />;
  }
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs whitespace-nowrap ${cls}`}>
      {icon}
      <span>{label ?? status}</span>
    </span>
  );
}

export function RatingSelector({
  label,
  value,
  onChange,
  lang,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  lang: Lang;
}) {
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-[#1B241F]">{label}</label>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {RATING_SCALE.map((r) => {
          const active = value === r.value;
          return (
            <button
              key={r.value}
              type="button"
              onClick={() => onChange(r.value)}
              className={`min-h-[44px] px-3 py-2 rounded-lg border text-left transition-colors ${
                active
                  ? 'border-[#245440] bg-[#EBF3EE] text-[#1A3E2F]'
                  : 'border-[#E1E5DF] bg-white text-[#54635B] hover:border-[#CBD3C8]'
              }`}
            >
              <div className="text-sm font-semibold tabular-nums">{r.value} — {r.labelSw}</div>
              <div className="text-[11px] opacity-80">{lang === 'en' ? r.labelEn : r.labelSw}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function RatingDisplay({ value, lang }: { value: number; lang: Lang }) {
  const info = RATING_LABEL_MAP[value] ?? { sw: String(value), en: String(value) };
  return (
    <span className="tabular-nums text-xs text-[#1B241F]">
      <strong className="font-mono font-medium">{value}</strong>
      <span className="text-[#75837B] mx-1">·</span>
      <span>{lang === 'en' ? `${info.sw} (${info.en})` : info.sw}</span>
    </span>
  );
}

export function Toast({
  message,
  type,
  onClose,
}: {
  message: string;
  type: 'success' | 'error';
  onClose: () => void;
}) {
  return (
    <div
      role="status"
      className={`fixed bottom-20 md:bottom-6 right-4 left-4 md:left-auto md:max-w-md z-50 flex items-start gap-3 px-4 py-3 rounded-lg border bg-white shadow-lg ${
        type === 'success' ? 'border-[#1E6B47]/30 text-[#1B241F]' : 'border-[#A62E2E]/40 text-[#A62E2E]'
      }`}
    >
      {type === 'success' ? (
        <CheckCircle2 className="w-4 h-4 text-[#1E6B47] shrink-0 mt-0.5" />
      ) : (
        <AlertCircle className="w-4 h-4 text-[#A62E2E] shrink-0 mt-0.5" />
      )}
      <p className="text-sm flex-1 leading-snug">{message}</p>
      <button onClick={onClose} aria-label="Close notification" className="text-[#75837B] hover:text-[#1B241F]">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-12 px-6 text-center border border-[#E1E5DF] rounded-xl bg-white">
      <h3 className="font-serif text-2xl font-semibold text-[#1B241F]">{title}</h3>
      <p className="text-sm text-[#54635B] mt-2 max-w-md mx-auto leading-relaxed">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
