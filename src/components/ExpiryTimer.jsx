import { Clock } from 'lucide-react';
import { formatCountdown, getUrgencyLevel } from '../utils/time';

export default function ExpiryTimer({ expiry, nowMs, compact = false }) {
  const urgency = getUrgencyLevel(expiry, nowMs);
  const label = formatCountdown(expiry, nowMs);

  const colorMap = {
    critical: 'text-[#EF4444]',
    soon: 'text-amber-700',
    available: 'text-[#15803D]',
    expired: 'text-neutral-500',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-mono text-xs font-semibold tabular-nums ${colorMap[urgency.key]}`}
      title={`Expires at ${new Date(expiry).toLocaleTimeString()}`}
    >
      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{compact ? label : urgency.key === 'expired' ? 'Expired' : `${label} left`}</span>
    </span>
  );
}
