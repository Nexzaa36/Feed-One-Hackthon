import { Link } from "react-router-dom";
import {
  CameraOff,
  Clock,
  Footprints,
  MapPin,
  Navigation,
  Package,
  RefreshCw,
  Truck,
} from "lucide-react";
// import { api } from '../services/api';
import { api, getAssetUrl } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useCountdownTick } from "../hooks/useCountdown";
import { useRescuePulse } from "../hooks/useRescuePulse";
import ExpiryTimer from "../components/ExpiryTimer";
import { formatKolkataTime } from "../utils/time";

const STATUS_BADGE = {
  reserved: "bg-[#DCFCE7] text-[#15803D] border-emerald-200",
  pickup_pending: "bg-sky-50 text-sky-800 border-sky-200",
  extension_requested: "bg-amber-50 text-amber-800 border-amber-200",
  extended: "bg-[#DCFCE7] text-[#102A1C] border-emerald-300",
  collected: "bg-emerald-900 text-white border-emerald-900",
  expired: "bg-neutral-100 text-neutral-600 border-neutral-200",
  released: "bg-amber-50 text-amber-800 border-amber-200",
  cancelled: "bg-red-50 text-red-700 border-red-200",
};

export default function MyOrdersPage() {
  const { user } = useAuth();
  const nowMs = useCountdownTick(1000);
  const { data, loading, error, refresh } = useRescuePulse(
    () => api.getOrders(),
    10000,
    Boolean(user),
  );

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#102A1C]">
          Sign In to View Your Orders
        </h1>
        <p className="text-sm text-emerald-900/70">
          Track active 15-minute pickup locks, Rescue Passports, and Campus
          Delivery orders in real time.
        </p>
        <Link
          to="/auth"
          className="inline-flex rounded-xl bg-[#15803D] px-5 py-2.5 text-sm font-semibold text-white"
        >
          Sign In
        </Link>
      </div>
    );
  }

  const orders = data?.orders || [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#102A1C]">
            My Orders &amp; Rescue Passports
          </h1>
          <p className="mt-1 text-sm text-emerald-900/70">
            Live order tracking, 15-minute pickup countdowns, extension
            requests, and 6-digit codes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => refresh()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-950/15 bg-white px-4 py-2 text-xs font-semibold text-[#102A1C] hover:bg-[#DCFCE7]/50 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
          <Link
            to="/radar"
            className="rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
          >
            Browse Rescue Radar
          </Link>
        </div>
      </div>

      {loading && !data ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-64 animate-pulse rounded-3xl border border-emerald-950/10 bg-white"
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-emerald-950/15 bg-white p-12 text-center space-y-3">
          <Package
            className="mx-auto h-9 w-9 text-emerald-900/40"
            aria-hidden="true"
          />
          <h2 className="font-display text-lg font-bold text-[#102A1C]">
            No orders yet
          </h2>
          <p className="text-sm text-emerald-900/65 max-w-md mx-auto">
            Reserve surplus food on Rescue Radar with Self Pickup or Campus
            Delivery to track your order here.
          </p>
          <Link
            to="/radar"
            className="inline-flex rounded-xl bg-[#15803D] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Open Rescue Radar
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {orders.map((order) => {
            const c = order.claim;
            const d = order.delivery;
            const deadline = c.pickup_deadline || c.expiry;
            const active = [
              "reserved",
              "extended",
              "extension_requested",
              "pickup_pending",
            ].includes(c.status);
            // const photoUrl = c.images?.[0]?.imageUrl || c.images?.[0]?.image_url || c.image_url || null;
            const photoUrl = getAssetUrl(
              c.images?.[0]?.imageUrl ||
                c.images?.[0]?.image_url ||
                c.image_url ||
                null,
            );
            return (
              <article
                key={order.id}
                className="flex flex-col overflow-hidden rounded-3xl border border-emerald-950/12 bg-white shadow-xs"
              >
                <div className="relative aspect-[16/9] w-full bg-[#EFF1EC]">
                  {photoUrl ? (
                    <img
                      src={photoUrl}
                      alt={c.food_name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center text-emerald-950/50">
                      <CameraOff className="h-5 w-5" aria-hidden="true" />
                      <span className="mt-1 text-xs font-medium">
                        Photo unavailable
                      </span>
                    </div>
                  )}
                  <span
                    className={`absolute right-3 top-3 rounded-full border px-2.5 py-1 text-[11px] font-bold uppercase ${
                      STATUS_BADGE[c.status] || STATUS_BADGE.reserved
                    }`}
                  >
                    {c.status.replace("_", " ")}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between p-5 space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display text-lg font-bold text-[#102A1C]">
                          {c.food_name}
                        </h3>
                        <p className="text-xs text-emerald-900/65">
                          {c.quantity} portion{c.quantity > 1 ? "s" : ""} ·{" "}
                          {c.donor_name || "Campus Donor"}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#F8FAF5] px-2 py-1 text-[11px] font-semibold text-[#102A1C]">
                        {c.fulfillment_method === "delivery_partner" ? (
                          <>
                            <Truck
                              className="h-3.5 w-3.5 text-[#15803D]"
                              aria-hidden="true"
                            />
                            Delivery
                          </>
                        ) : (
                          <>
                            <Footprints
                              className="h-3.5 w-3.5 text-[#15803D]"
                              aria-hidden="true"
                            />
                            Self Pickup
                          </>
                        )}
                      </span>
                    </div>

                    <p className="flex items-center gap-1.5 text-xs text-emerald-900/75">
                      <MapPin
                        className="h-3.5 w-3.5 text-[#15803D]"
                        aria-hidden="true"
                      />
                      {d?.dropoff_address
                        ? `${c.location} → ${d.dropoff_address}`
                        : c.location}
                    </p>

                    {d && (
                      <p className="text-xs font-semibold text-[#15803D]">
                        Courier Status: {d.status.replace(/_/g, " ")}
                      </p>
                    )}

                    <div className="flex items-center justify-between rounded-xl bg-[#F8FAF5] px-3 py-2 text-xs">
                      <span className="inline-flex items-center gap-1 text-emerald-900/75">
                        <Clock
                          className="h-3.5 w-3.5 text-[#15803D]"
                          aria-hidden="true"
                        />
                        {deadline
                          ? `Hold till ${formatKolkataTime(deadline)}`
                          : "Active"}
                      </span>
                      {active && deadline && (
                        <ExpiryTimer expiry={deadline} nowMs={nowMs} compact />
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-emerald-950/8 pt-3">
                    {c.pickup_code ? (
                      <span className="font-mono text-sm font-extrabold tracking-widest text-[#102A1C]">
                        Code: {c.pickup_code}
                      </span>
                    ) : (
                      <span className="text-xs text-emerald-900/55">
                        Order #{order.id.slice(-6)}
                      </span>
                    )}
                    <Link
                      to={`/orders/${order.id}/track`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#102A1C] px-3.5 py-2 text-xs font-semibold text-[#BDF567] hover:bg-[#15803D] hover:text-white"
                    >
                      <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                      Track Order
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
