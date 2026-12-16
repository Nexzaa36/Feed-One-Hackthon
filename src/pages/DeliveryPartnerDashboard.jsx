import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  KeyRound,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  ShieldAlert,
  Truck,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useRescuePulse } from '../hooks/useRescuePulse';
import { useCountdownTick } from '../hooks/useCountdown';
import ExpiryTimer from '../components/ExpiryTimer';

export default function DeliveryPartnerDashboard() {
  const { user } = useAuth();
  const nowMs = useCountdownTick(1000);
  const enabled = user?.role === 'delivery_partner' || user?.role === 'admin';
  const { data, loading, error, refresh } = useRescuePulse(() => api.getAvailableDeliveries(), 10000, enabled);

  const [feedback, setFeedback] = useState(null);
  const [pickupCodes, setPickupCodes] = useState({});
  const [deliveryCodes, setDeliveryCodes] = useState({});
  const [trackingDeliveryId, setTrackingDeliveryId] = useState(null);
  const watchIdRef = useRef(null);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  if (!enabled) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#102A1C]">Campus Delivery Partner Access Only</h1>
        <p className="text-sm text-emerald-900/70">
          Approved Campus Delivery Partner accounts are provisioned through Feed One administration.
        </p>
        <Link to="/radar" className="inline-flex rounded-xl bg-[#15803D] px-5 py-2.5 text-sm font-semibold text-white">
          Return to Rescue Radar
        </Link>
      </div>
    );
  }

  const toggleLiveLocation = (deliveryId) => {
    if (trackingDeliveryId === deliveryId) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setTrackingDeliveryId(null);
      return;
    }

    if (!navigator.geolocation) {
      setFeedback({ type: 'error', text: 'Browser geolocation is not supported on this device.' });
      return;
    }

    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }

    setTrackingDeliveryId(deliveryId);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        api
          .updateDeliveryLocation(deliveryId, {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
          })
          .catch(() => {});
      },
      (geoErr) => {
        setFeedback({ type: 'error', text: `GPS permission unavailable: ${geoErr.message}` });
        setTrackingDeliveryId(null);
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 10000 }
    );
  };

  const handleAccept = async (deliveryId) => {
    setFeedback(null);
    try {
      await api.acceptDelivery(deliveryId);
      setFeedback({ type: 'success', text: 'Delivery assigned! Head to the donor location before the pickup deadline.' });
      await refresh({ silent: true });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  const handleStatus = async (deliveryId, status) => {
    setFeedback(null);
    try {
      await api.updateDeliveryStatus(deliveryId, status);
      setFeedback({ type: 'success', text: `Delivery status updated to ${status.replace(/_/g, ' ')}.` });
      await refresh({ silent: true });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  const handlePickupVerify = async (e, deliveryId) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await api.verifyDeliveryPickup(deliveryId, (pickupCodes[deliveryId] || '').trim());
      setFeedback({ type: 'success', text: 'Courier pickup verified! Auto-restock is halted. Deliver to recipient.' });
      await refresh({ silent: true });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  const handleCompleteDelivery = async (e, deliveryId) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await api.completeDelivery(deliveryId, (deliveryCodes[deliveryId] || '').trim());
      if (trackingDeliveryId === deliveryId && watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
        setTrackingDeliveryId(null);
      }
      setFeedback({ type: 'success', text: 'Delivery verified with recipient code and marked completed!' });
      await refresh({ silent: true });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  const available = data?.available || [];
  const mine = data?.mine || [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-semibold text-[#15803D]">
            <Truck className="h-3.5 w-3.5" /> Campus Delivery Partner Hub
          </span>
          <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[#102A1C]">
            Active Courier Dispatch
          </h1>
          <p className="mt-1 text-sm text-emerald-900/70">
            Accept campus rescues atomically, verify pickup codes at the kitchen, and complete recipient verification.
          </p>
        </div>
        <button
          type="button"
          onClick={() => refresh()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-950/15 bg-white px-4 py-2 text-xs font-semibold text-[#102A1C] cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh Dispatch
        </button>
      </div>

      {feedback && (
        <div
          className={`flex items-start gap-2 rounded-2xl border px-4 py-3 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-[#DCFCE7] text-[#102A1C]'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {feedback.type === 'success' ? <CheckCircle2 className="h-4 w-4 text-[#15803D]" /> : <ShieldAlert className="h-4 w-4 text-[#EF4444]" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {error && <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}

      {/* My Active Deliveries */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold text-[#102A1C]">My Assigned Deliveries ({mine.length})</h2>
        {mine.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-emerald-950/15 bg-white p-8 text-center text-sm text-emerald-900/65">
            No assigned deliveries yet. Accept an available request below.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {mine.map((del) => (
              <div key={del.id} className="rounded-3xl border border-emerald-950/15 bg-white p-5 space-y-4 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-bold text-[#102A1C]">
                      {del.status.replace(/_/g, ' ')}
                    </span>
                    <h3 className="mt-1.5 font-display text-lg font-bold text-[#102A1C]">
                      {del.food_name} ({del.quantity || 1} portions)
                    </h3>
                  </div>
                  {del.pickup_deadline && ['PARTNER_ASSIGNED', 'GOING_TO_PICKUP', 'ARRIVED_AT_PICKUP'].includes(del.status) && (
                    <ExpiryTimer expiry={del.pickup_deadline} nowMs={nowMs} compact />
                  )}
                </div>

                <div className="space-y-1.5 text-xs text-emerald-900/80 rounded-2xl bg-[#F8FAF5] p-3.5">
                  <p className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#15803D]" /> <strong>Pickup:</strong> {del.pickup_address}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#102A1C]" /> <strong>Drop-off:</strong> {del.dropoff_address}
                  </p>
                  {del.storage_handling_notes && (
                    <p><strong>Handling:</strong> {del.storage_handling_notes}</p>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1.5">
                    {del.donor_phone && (
                      <a
                        href={`tel:${del.donor_phone}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-white border border-emerald-950/15 px-2.5 py-1 font-semibold text-[#102A1C]"
                      >
                        <Phone className="h-3 w-3 text-[#15803D]" /> Call Donor
                      </a>
                    )}
                    {del.contact_phone && (
                      <a
                        href={`tel:${del.contact_phone}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-white border border-emerald-950/15 px-2.5 py-1 font-semibold text-[#102A1C]"
                      >
                        <Phone className="h-3 w-3 text-[#15803D]" /> Call Claimer
                      </a>
                    )}
                    {!['DELIVERED', 'CANCELLED', 'FAILED'].includes(del.status) && (
                      <button
                        type="button"
                        onClick={() => toggleLiveLocation(del.id)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold cursor-pointer ${
                          trackingDeliveryId === del.id
                            ? 'bg-[#102A1C] text-[#BDF567]'
                            : 'bg-white border border-emerald-950/15 text-[#102A1C]'
                        }`}
                      >
                        <Navigation className="h-3 w-3" />
                        {trackingDeliveryId === del.id ? 'Stop GPS Sharing' : 'Share Live GPS'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Next Step Actions */}
                <div className="space-y-3">
                  {del.status === 'PARTNER_ASSIGNED' && (
                    <button
                      type="button"
                      onClick={() => handleStatus(del.id, 'GOING_TO_PICKUP')}
                      className="w-full rounded-xl bg-[#15803D] py-2.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      Start Going to Pickup
                    </button>
                  )}
                  {del.status === 'GOING_TO_PICKUP' && (
                    <button
                      type="button"
                      onClick={() => handleStatus(del.id, 'ARRIVED_AT_PICKUP')}
                      className="w-full rounded-xl bg-[#15803D] py-2.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      Mark Arrived at Pickup
                    </button>
                  )}
                  {['PARTNER_ASSIGNED', 'GOING_TO_PICKUP', 'ARRIVED_AT_PICKUP'].includes(del.status) && (
                    <form onSubmit={(e) => handlePickupVerify(e, del.id)} className="flex gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        placeholder="6-digit Donor Pickup Code"
                        value={pickupCodes[del.id] || ''}
                        onChange={(e) =>
                          setPickupCodes((prev) => ({ ...prev, [del.id]: e.target.value.replace(/\D/g, '').slice(0, 6) }))
                        }
                        className="flex-1 rounded-xl border border-emerald-950/15 bg-[#F8FAF5] px-3 py-2 font-mono text-xs font-bold"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1 rounded-xl bg-[#102A1C] px-3.5 py-2 text-xs font-semibold text-[#BDF567] cursor-pointer"
                      >
                        <KeyRound className="h-3.5 w-3.5" /> Verify Pickup
                      </button>
                    </form>
                  )}

                  {del.status === 'PICKED_UP' && (
                    <button
                      type="button"
                      onClick={() => handleStatus(del.id, 'ON_THE_WAY')}
                      className="w-full rounded-xl bg-[#15803D] py-2.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      Mark On the Way to Recipient
                    </button>
                  )}
                  {del.status === 'ON_THE_WAY' && (
                    <button
                      type="button"
                      onClick={() => handleStatus(del.id, 'ARRIVED_AT_DESTINATION')}
                      className="w-full rounded-xl bg-[#15803D] py-2.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      Mark Arrived at Drop-off
                    </button>
                  )}
                  {['PICKED_UP', 'ON_THE_WAY', 'ARRIVED_AT_DESTINATION'].includes(del.status) && (
                    <form onSubmit={(e) => handleCompleteDelivery(e, del.id)} className="flex gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        placeholder="Recipient 6-digit Code"
                        value={deliveryCodes[del.id] || ''}
                        onChange={(e) =>
                          setDeliveryCodes((prev) => ({
                            ...prev,
                            [del.id]: e.target.value.replace(/\D/g, '').slice(0, 6),
                          }))
                        }
                        className="flex-1 rounded-xl border border-emerald-950/15 bg-[#F8FAF5] px-3 py-2 font-mono text-xs font-bold"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1 rounded-xl bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                      >
                        Complete Delivery
                      </button>
                    </form>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Available Delivery Pool */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold text-[#102A1C]">Available Delivery Requests ({available.length})</h2>
        {loading && !data ? (
          <p className="text-sm text-emerald-900/65">Loading available delivery requests...</p>
        ) : available.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-emerald-950/15 bg-white p-8 text-center text-sm text-emerald-900/65">
            No open campus delivery requests right now.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {available.map((del) => (
              <div key={del.id} className="rounded-2xl border border-emerald-950/12 bg-white p-5 space-y-3 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold text-[#102A1C]">{del.food_name}</h3>
                    <p className="text-xs text-emerald-900/65">{del.quantity || 1} portion(s)</p>
                  </div>
                  {del.pickup_deadline && <ExpiryTimer expiry={del.pickup_deadline} nowMs={nowMs} compact />}
                </div>
                <p className="text-xs text-emerald-900/80">
                  <strong>From:</strong> {del.pickup_address}
                </p>
                <button
                  type="button"
                  onClick={() => handleAccept(del.id)}
                  className="w-full rounded-xl bg-[#102A1C] py-2.5 text-xs font-semibold text-[#BDF567] hover:bg-[#15803D] hover:text-white cursor-pointer"
                >
                  Accept Delivery Request
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
