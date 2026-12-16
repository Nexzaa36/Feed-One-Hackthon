export function getMinutesRemaining(expiryIso, nowMs = Date.now()) {
  const diffMs = new Date(expiryIso).getTime() - nowMs;
  return Math.max(0, Math.floor(diffMs / 60000));
}

export function getUrgencyLevel(expiryIso, nowMs = Date.now()) {
  const diffMs = new Date(expiryIso).getTime() - nowMs;
  if (diffMs <= 0) {
    return {
      key: 'expired',
      label: 'Expired',
      badgeClass: 'bg-neutral-100 text-neutral-600 border-neutral-200',
      dotClass: 'bg-neutral-400',
    };
  }
  const minutes = diffMs / 60000;
  if (minutes < 30) {
    return {
      key: 'critical',
      label: 'Critical',
      badgeClass: 'bg-red-50 text-red-700 border-red-200',
      dotClass: 'bg-[#EF4444]',
    };
  }
  if (minutes <= 60) {
    return {
      key: 'soon',
      label: 'Rescue soon',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      dotClass: 'bg-[#F59E0B]',
    };
  }
  return {
    key: 'available',
    label: 'Available',
    badgeClass: 'bg-[#DCFCE7] text-[#15803D] border-emerald-200',
    dotClass: 'bg-[#15803D]',
  };
}

export function formatCountdown(expiryIso, nowMs = Date.now()) {
  const diffMs = new Date(expiryIso).getTime() - nowMs;
  if (diffMs <= 0) return '00:00';
  const totalSeconds = Math.floor(diffMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}h ${pad(minutes)}m ${pad(seconds)}s`;
  }
  return `${pad(minutes)}m ${pad(seconds)}s`;
}

export function formatKolkataTime(isoString) {
  if (!isoString) return '—';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    day: 'numeric',
    month: 'short',
  }).format(d);
}

export function toLocalDateTimeInput(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
