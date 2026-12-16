export default function DashboardStats({ items }) {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.label}
            className="rounded-2xl border border-emerald-950/10 bg-white p-5 shadow-xs flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-emerald-900/65">{item.label}</span>
              {Icon && (
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${item.iconBg || 'bg-[#DCFCE7] text-[#15803D]'}`}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
              )}
            </div>
            <div className="mt-3">
              <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#102A1C] tabular-nums">
                {item.value}
              </p>
              {item.hint && (
                <p className="mt-1 text-xs text-emerald-900/60">{item.hint}</p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
