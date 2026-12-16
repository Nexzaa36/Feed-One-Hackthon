import { getUrgencyLevel } from '../utils/time';

export default function UrgencyBadge({ expiry, nowMs }) {
  const urgency = getUrgencyLevel(expiry, nowMs);

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${urgency.badgeClass}`}
    >
      <span
        className={`h-2 w-2 rounded-full ${urgency.dotClass} ${
          urgency.key === 'critical' ? 'animate-pulse' : ''
        }`}
        aria-hidden="true"
      />
      {urgency.label}
    </span>
  );
}
