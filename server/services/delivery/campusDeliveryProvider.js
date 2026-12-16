import { env } from '../../config/env.js';

export const campusDeliveryProvider = {
  id: 'campus_delivery',
  name: 'Campus Delivery Partner',
  description: 'Verified campus volunteer / runner courier within campus boundaries.',

  async getQuoteOrStatus({ pickupLocation = '', dropoffAddress = '', expiresAt = null } = {}) {
    if (!env.enableCampusDelivery) {
      return {
        id: this.id,
        name: this.name,
        enabled: false,
        available: false,
        reason: 'Campus delivery is currently disabled by administrator configuration.',
        deliveryFee: null,
        estimatedMinutes: null,
        estimatedDeliveryAt: null,
        disclaimer: null,
      };
    }

    const now = Date.now();
    const estimatedMinutes = 22;
    const expiryMs = expiresAt ? new Date(expiresAt).getTime() : null;
    const remainingMinutes = expiryMs ? Math.floor((expiryMs - now) / 60000) : null;
    const feasible = remainingMinutes === null ? true : remainingMinutes >= 15;

    return {
      id: this.id,
      name: this.name,
      enabled: true,
      available: feasible,
      reason: feasible
        ? 'Campus runner assignment opens immediately after order confirmation.'
        : `Insufficient food freshness window (${remainingMinutes}m left before expiry) for campus delivery.`,
      pickupLocation: pickupLocation || null,
      dropoffAddress: dropoffAddress || null,
      deliveryFee: 0,
      currency: 'INR',
      estimatedMinutes: feasible ? estimatedMinutes : null,
      estimatedDeliveryAt: feasible ? new Date(now + estimatedMinutes * 60 * 1000).toISOString() : null,
      disclaimer:
        'Campus Delivery estimates are heuristic campus runner timings and do not represent live courier guarantees or food safety certification.',
    };
  },
};
