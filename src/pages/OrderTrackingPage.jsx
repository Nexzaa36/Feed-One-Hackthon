import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertTriangle,
  ArrowLeft,
  CameraOff,
  CheckCircle2,
  Clock,
  Footprints,
  HelpCircle,
  Loader2,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  TimerReset,
  Truck,
  XCircle,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useCountdownTick } from '../hooks/useCountdown';
import { useSocket, useSocketEvent } from '../hooks/useSocket';
import { formatCountdown, formatKolkataTime } from '../utils/time';

const SELF_PICKUP_STEPS = ['Order Confirmed', 'Awaiting Pickup', 'Pickup Verified', 'Collected'];
const DELIVERY_STEPS = [
  'Order Confirmed',
  'Delivery Partner Assigned',
  'Partner Going to Pickup',
  'Food Picked Up',
  'On the Way',
  'Delivered',
];

function getStepperIndex(order) {
  if (!order) return 0;
  const c = order.claim;
  const d = order.delivery;
  if (c.fulfillment_method === 'delivery_partner' && d) {
    if (d.status === 'DELIVERED' || c.status === 'collected') return 5;
    if (['ON_THE_WAY', 'ARRIVED_AT_DESTINATION'].includes(d.status)) return 4;
    if (d.status === 'PICKED_UP') return 3;
    if (['GOING_TO_PICKUP', 'ARRIVED_AT_PICKUP'].includes(d.status)) return 2;
    if (d.status === 'PARTNER_ASSIGNED') return 1;
    return 0;
  }
  if (c.status === 'collected') return 3;
  if (c.status === 'pickup_pending') return 2;
  return 1;
}

function CountdownRing({ deadline, startTime, nowMs }) {
  const endMs = deadline ? new Date(deadline).getTime() : nowMs;
  const startMs = startTime ? new Date(startTime).getTime() : endMs - 15 * 60000;
  const total = Math.max(1000, endMs - startMs);
  const rem = Math.max(0, endMs - nowMs);
  const pct = Math.min(100, Math.max(0, Math.round((rem / total) * 100)));
  const r = 34;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - pct / 100);
  const urgent = rem <= 5 * 60000;

  return (
    <div className="relative flex h-24 w-24 items-center justify-center shrink-0">
      <svg className="h-24 w-24 -rotate-90" viewBox="0 0 80 80">
        <circle cx="40" cy="40" r={r} fill="none" stroke="#E2E8F0" strokeWidth="6" />
        <circle
          cx="40"
          cy="40"
          r={r}
          fill="none"
          stroke={urgent ? '#EF4444' : '#15803D'}
          strokeWidth="6"
          strokeDasharray={circ}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute text-center">
        <p className={`font-mono text-xs font-bold tabular-nums ${urgent ? 'text-[#EF4444]' : 'text-[#102A1C]'}`}>
          {rem <= 0 ? '00:00' : formatCountdown(deadline, nowMs)}
        </p>
        <p className="text-[9px] font-semibold uppercase text-emerald-900/60">Left</p>
      </div>
    </div>
  );
}

function LiveDeliveryMap({ location }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || !location?.lat || !location?.lng) return undefined;

    if (!mapRef.current) {
      mapRef.current = L.map(containerRef.current).setView([location.lat, location.lng], 16);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(mapRef.current);
      markerRef.current = L.circleMarker([location.lat, location.lng], {
        radius: 9,
        color: '#102A1C',
        fillColor: '#BDF567',
        fillOpacity: 1,
        weight: 3,
      })
        .addTo(mapRef.current)
        .bindPopup('Campus Delivery Partner (Live GPS)');
    } else {
      mapRef.current.setView([location.lat, location.lng]);
      markerRef.current?.setLatLng([location.lat, location.lng]);
    }

    return undefined;
  }, [location?.lat, location?.lng]);

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
      }
    };
  }, []);

  return <div ref={containerRef} className="h-56 w-full rounded-2xl border border-emerald-950/15 z-0" />;
}

export default function OrderTrackingPage() {
  const { orderId } = useParams();
  const { user } = useAuth();
  const nowMs = useCountdownTick(1000);
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const [extOpen, setExtOpen] = useState(false);
  const [extMinutes, setExtMinutes] = useState(10);
  const [extReason, setExtReason] = useState('');
  const [submittingExt, setSubmittingExt] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const loadOrder = useCallback(async ({ silent = false } = {}) => {
    if (!orderId || !user) return;
    if (!silent) setLoading(true);
    try {
      const res = await api.getOrder(orderId);
      setOrder(res.order);
      setError('');
    } catch (err) {
      setError(err.message || 'Unable to load order.');
    } finally {
      setLoading(false);
    }
  }, [orderId, user]);

  useEffect(() => {
    loadOrder();
    const id = setInterval(() => loadOrder({ silent: true }), 12000);
    return () => clearInterval(id);
  }, [loadOrder]);

  const { connected } = useSocket({
    enabled: Boolean(user && orderId),
    orderId,
    onReconnect: () => loadOrder({ silent: true }),
  });

  const silentRefresh = useCallback(() => loadOrder({ silent: true }), [loadOrder]);
  useSocketEvent('reservation:updated', silentRefresh, Boolean(orderId));
  useSocketEvent('reservation:expired', silentRefresh, Boolean(orderId));
  useSocketEvent('extension:requested', silentRefresh, Boolean(orderId));
  useSocketEvent('extension:approved', silentRefresh, Boolean(orderId));
  useSocketEvent('extension:rejected', silentRefresh, Boolean(orderId));
  useSocketEvent('delivery:assigned', silentRefresh, Boolean(orderId));
  useSocketEvent('delivery:status', silentRefresh, Boolean(orderId));
  useSocketEvent('order:completed', silentRefresh, Boolean(orderId));
  useSocketEvent(
    'delivery:location',
    useCallback((payload) => {
      if (!payload || payload.claim_id !== orderId) return;
      setOrder((prev) =>
        prev?.delivery
          ? {
              ...prev,
              delivery: {
                ...prev.delivery,
                current_location: {
                  lat: payload.lat,
                  lng: payload.lng,
                  accuracy: payload.accuracy,
                  updated_at: payload.updated_at,
                },
              },
            }
          : prev
      );
    }, [orderId]),
    Boolean(orderId)
  );

  const handleRequestExtension = async (e) => {
    e.preventDefault();
    setActionError('');
    setActionSuccess('');
    setSubmittingExt(true);
    try {
      await api.requestClaimExtension(orderId, { requested_minutes: extMinutes, reason: extReason });
      setActionSuccess(`Requested +${extMinutes} minute extension. Waiting for donor approval.`);
      setExtOpen(false);
      setExtReason('');
      await loadOrder({ silent: true });
    } catch (err) {
      setActionError(err.message);
    } finally {
      setSubmittingExt(false);
    }
  };

  const handleCancelOrder = async () => {
    setActionError('');
    setActionSuccess('');
    setCancelling(true);
    try {
      await api.cancelClaim(orderId);
      setActionSuccess('Reservation cancelled and unclaimed portions returned to Rescue Radar.');
      await loadOrder({ silent: true });
    } catch (err) {
      setActionError(err.message);
    } finally {
      setCancelling(false);
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#102A1C]">Sign In to Track Order</h1>
        <Link to="/auth" className="inline-flex rounded-xl bg-[#15803D] px-5 py-2.5 text-sm font-semibold text-white">
          Sign In
        </Link>
      </div>
    );
  }

  if (loading && !order) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 space-y-4">
        <div className="h-44 animate-pulse rounded-3xl bg-white border border-emerald-950/10" />
        <div className="h-64 animate-pulse rounded-3xl bg-white border border-emerald-950/10" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 space-y-4">
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error || 'Order not found.'}</div>
        <Link to="/orders" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#15803D]">
          <ArrowLeft className="h-4 w-4" /> Back to My Orders
        </Link>
      </div>
    );
  }

  const c = order.claim;
  const d = order.delivery;
  const deadline = c.pickup_deadline || c.expiry;
  const active = ['reserved', 'extended', 'extension_requested', 'pickup_pending'].includes(c.status);
  const canRequestExt =
    user.role === 'claimer' &&
    ['reserved'].includes(c.status) &&
    (c.extension_count || 0) < 1 &&
    (!d || !['PICKED_UP', 'ON_THE_WAY', 'ARRIVED_AT_DESTINATION', 'DELIVERED'].includes(d.status));
  const canCancel =
    user.role === 'claimer' &&
    ['reserved', 'extended', 'extension_requested'].includes(c.status) &&
    (!d || !['PICKED_UP', 'ON_THE_WAY', 'ARRIVED_AT_DESTINATION', 'DELIVERED'].includes(d.status));

  const steps = c.fulfillment_method === 'delivery_partner' ? DELIVERY_STEPS : SELF_PICKUP_STEPS;
  const activeStep = getStepperIndex(order);
  const photoUrl = c.images?.[0]?.imageUrl || c.images?.[0]?.image_url || c.image_url || null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-6 pb-24 sm:pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/orders"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-950/15 bg-white text-[#102A1C] hover:bg-[#DCFCE7]"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <p className="text-xs font-mono uppercase tracking-wider text-emerald-900/60">Order #{order.id}</p>
            <h1 className="font-display text-2xl font-bold text-[#102A1C]">{c.food_name}</h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              connected ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-amber-50 text-amber-800'
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${connected ? 'bg-[#15803D] animate-pulse' : 'bg-amber-500'}`} />
            {connected ? 'Socket.IO Live' : 'Polling Fallback'}
          </span>
          <button
            type="button"
            onClick={() => loadOrder({ silent: true })}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-950/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#102A1C] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Sync
          </button>
        </div>
      </div>

      {actionError && (
        <div className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#EF4444]" />
          <span>{actionError}</span>
        </div>
      )}
      {actionSuccess && (
        <div className="flex items-start gap-2 rounded-2xl border border-emerald-200 bg-[#DCFCE7] px-4 py-3 text-xs font-medium text-[#102A1C]">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15803D]" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Main Overview Bento */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-6">
          <div className="overflow-hidden rounded-3xl border border-emerald-950/12 bg-white shadow-xs">
            <div className="relative h-56 w-full bg-[#EFF1EC]">
              {photoUrl ? (
                <img src={photoUrl} alt={c.food_name} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center text-emerald-950/50">
                  <CameraOff className="h-7 w-7" />
                  <span className="mt-1 text-xs font-semibold">Photo unavailable</span>
                </div>
              )}
              <div className="absolute inset-x-4 bottom-3 flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full bg-[#102A1C]/90 px-3 py-1 text-xs font-semibold text-[#BDF567]">
                  {c.quantity} portion{c.quantity > 1 ? 's' : ''} reserved
                </span>
                <span className="rounded-full bg-white/95 px-3 py-1 text-xs font-bold text-[#102A1C]">
                  Status: {c.status.replace(/_/g, ' ')}
                </span>
              </div>
            </div>

            <div className="p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1.5 text-sm">
                <p className="inline-flex items-center gap-1.5 font-semibold text-[#102A1C]">
                  {c.fulfillment_method === 'delivery_partner' ? (
                    <>
                      <Truck className="h-4 w-4 text-[#15803D]" /> Campus Delivery Partner
                    </>
                  ) : (
                    <>
                      <Footprints className="h-4 w-4 text-[#15803D]" /> Self Pickup
                    </>
                  )}
                </p>
                <p className="flex items-center gap-1.5 text-xs text-emerald-900/75">
                  <MapPin className="h-3.5 w-3.5 text-[#15803D]" />
                  Pickup: {c.location}
                </p>
                {d?.dropoff_address && (
                  <p className="flex items-center gap-1.5 text-xs text-emerald-900/75">
                    <MapPin className="h-3.5 w-3.5 text-[#102A1C]" />
                    Drop-off: {d.dropoff_address}
                  </p>
                )}
                <p className="text-xs text-emerald-900/65">
                  Donor: <strong>{order.donor_contact?.name || c.donor_name || 'Campus Donor'}</strong>
                </p>
                {d?.estimated_delivery_at && (
                  <p className="text-xs text-[#15803D] font-semibold">
                    Est. delivery: {formatKolkataTime(d.estimated_delivery_at)} IST
                  </p>
                )}
              </div>

              {active && deadline && (
                <div className="flex items-center gap-3 rounded-2xl bg-[#F8FAF5] px-4 py-3">
                  <CountdownRing deadline={deadline} startTime={c.reserved_at} nowMs={nowMs} />
                  <div className="text-xs space-y-0.5">
                    <p className="font-bold text-[#102A1C]">Pickup Lock</p>
                    <p className="text-emerald-900/70">Before {formatKolkataTime(deadline)} IST</p>
                    <p className="text-[11px] text-emerald-900/55">Auto-restocks if missed</p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Stepper */}
          <div className="rounded-3xl border border-emerald-950/12 bg-white p-5 space-y-4">
            <h2 className="font-display text-base font-bold text-[#102A1C]">Order Progress</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {steps.map((label, idx) => {
                const done = idx <= activeStep;
                return (
                  <div
                    key={label}
                    className={`rounded-xl border p-2.5 text-xs ${
                      done
                        ? 'border-[#15803D] bg-[#DCFCE7]/50 text-[#102A1C] font-semibold'
                        : 'border-emerald-950/10 bg-[#F8FAF5] text-emerald-900/50'
                    }`}
                  >
                    <span className="block text-[10px] font-mono">Step {idx + 1}</span>
                    <span>{label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live GPS Map if partner location exists */}
          {d && (
            <div className="rounded-3xl border border-emerald-950/12 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-[#102A1C]">Delivery Partner Tracking</h2>
                <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D]">
                  {d.status.replace(/_/g, ' ')}
                </span>
              </div>
              {d.current_location?.lat != null && d.current_location?.lng != null ? (
                <>
                  <LiveDeliveryMap location={d.current_location} />
                  <p className="text-[11px] text-emerald-900/65">
                    Real partner GPS updated at {formatKolkataTime(d.current_location.updated_at)} IST
                  </p>
                </>
              ) : (
                <p className="rounded-2xl bg-[#F8FAF5] p-4 text-xs text-emerald-900/70">
                  Status-only tracking active. Live GPS map displays only when the assigned Campus Delivery Partner enables browser location sharing during active delivery.
                </p>
              )}
            </div>
          )}

          {/* Server-Timestamped Timeline */}
          <div className="rounded-3xl border border-emerald-950/12 bg-white p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-[#102A1C]">Verified Server Timeline</h2>
            <ol className="space-y-3 border-l-2 border-[#DCFCE7] pl-4">
              {(order.timeline || []).map((ev, idx) => (
                <li key={`${ev.event}-${idx}`} className="relative text-xs">
                  <span className="font-bold text-[#102A1C]">{ev.label}</span>
                  <span className="ml-2 font-mono text-[11px] text-emerald-900/60">
                    {ev.timestamp ? `${formatKolkataTime(ev.timestamp)} IST` : ''}
                  </span>
                  {ev.note && <p className="mt-0.5 text-emerald-900/70">{ev.note}</p>}
                </li>
              ))}
            </ol>
          </div>
        </div>

        {/* Right Action Column */}
        <div className="lg:col-span-5 space-y-5">
          {/* Verification Codes */}
          <div className="rounded-3xl border border-emerald-950/15 bg-[#102A1C] p-5 text-white space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#BDF567]">
              <ShieldCheck className="h-4 w-4" />
              Secure Verification Codes
            </div>

            {c.fulfillment_method === 'self_pickup' && (
              <div className="rounded-2xl bg-white/10 p-4">
                <p className="text-[11px] text-emerald-100/75">Show this 6-digit Pickup Code to the Donor</p>
                <p className="mt-1 font-mono text-3xl font-extrabold tracking-[0.25em] text-[#BDF567]">
                  {c.pickup_code || 'INVALIDATED'}
                </p>
              </div>
            )}

            {c.fulfillment_method === 'delivery_partner' && (
              <div className="space-y-3">
                {user.role === 'donor' && c.pickup_code && (
                  <div className="rounded-2xl bg-white/10 p-4">
                    <p className="text-[11px] text-emerald-100/75">Donor Handoff Code (Read/Confirm with Courier)</p>
                    <p className="mt-1 font-mono text-2xl font-extrabold tracking-[0.25em] text-[#BDF567]">
                      {c.pickup_code}
                    </p>
                  </div>
                )}
                {c.delivery_confirm_code && (
                  <div className="rounded-2xl bg-white/10 p-4">
                    <p className="text-[11px] text-emerald-100/75">
                      Recipient Delivery Confirmation Code (Give to Courier on Arrival)
                    </p>
                    <p className="mt-1 font-mono text-3xl font-extrabold tracking-[0.25em] text-[#BDF567]">
                      {c.delivery_confirm_code}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Contact Controls */}
          <div className="rounded-3xl border border-emerald-950/12 bg-white p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-[#102A1C]">Authorized Contacts</h2>
            {order.donor_contact?.phone ? (
              <a
                href={`tel:${order.donor_contact.phone}`}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#15803D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#166534]"
              >
                <Phone className="h-4 w-4" />
                Call Donor ({order.donor_contact.phone})
                {!order.donor_contact.phone_verified && (
                  <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px]">Unverified</span>
                )}
              </a>
            ) : (
              <p className="rounded-xl bg-[#F8FAF5] p-3 text-xs text-emerald-900/70">
                Donor phone calling is available when the donor shares a pickup phone number for active reservations.
              </p>
            )}

            {d?.delivery_partner_phone && (
              <a
                href={`tel:${d.delivery_partner_phone}`}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-950/15 bg-[#F8FAF5] px-4 py-2.5 text-sm font-semibold text-[#102A1C] hover:bg-[#DCFCE7]"
              >
                <Phone className="h-4 w-4 text-[#15803D]" />
                Call Partner: {d.delivery_partner_name} ({d.delivery_partner_phone})
              </a>
            )}
          </div>

          {/* Extension & Cancellation Controls */}
          {(canRequestExt || canCancel) && (
            <div className="rounded-3xl border border-emerald-950/12 bg-white p-5 space-y-3">
              <h2 className="font-display text-base font-bold text-[#102A1C]">Pickup Actions</h2>
              {canRequestExt && !extOpen && (
                <button
                  type="button"
                  onClick={() => setExtOpen(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-950 hover:bg-amber-100 cursor-pointer"
                >
                  <TimerReset className="h-4 w-4" />
                  Request Pickup Extension (+5 / +10 / +15m)
                </button>
              )}

              {extOpen && (
                <form onSubmit={handleRequestExtension} className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/50 p-3.5">
                  <div className="flex gap-2">
                    {[5, 10, 15].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setExtMinutes(m)}
                        className={`flex-1 rounded-lg py-1.5 text-xs font-bold cursor-pointer ${
                          extMinutes === m ? 'bg-[#102A1C] text-[#BDF567]' : 'bg-white border border-amber-200 text-[#102A1C]'
                        }`}
                      >
                        +{m} min
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={extReason}
                    onChange={(e) => setExtReason(e.target.value)}
                    placeholder="Reason (optional, e.g. Lab ran 5 mins late)"
                    className="w-full rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={submittingExt}
                      className="flex-1 rounded-xl bg-[#15803D] py-2 text-xs font-semibold text-white cursor-pointer"
                    >
                      {submittingExt ? 'Sending...' : 'Send Extension Request'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setExtOpen(false)}
                      className="rounded-xl border border-emerald-950/15 bg-white px-3 py-2 text-xs font-semibold cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                </form>
              )}

              {canCancel && (
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={handleCancelOrder}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                >
                  {cancelling ? <Loader2 className="h-4 w-4 animate-spin" /> : <XCircle className="h-4 w-4" />}
                  Cancel Reservation &amp; Release Stock
                </button>
              )}
            </div>
          )}

          {/* Help & Disclaimer */}
          <div className="rounded-3xl border border-emerald-950/10 bg-white p-5 space-y-2 text-xs text-emerald-900/75">
            <p className="flex items-center gap-1.5 font-bold text-[#102A1C]">
              <HelpCircle className="h-4 w-4 text-[#15803D]" />
              Pickup &amp; Food Safety Guidance
            </p>
            <p>
              Photos show the donor-provided appearance of food. They do not guarantee freshness, hygiene or allergen safety.
              Always inspect food and confirm allergens at pickup.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
