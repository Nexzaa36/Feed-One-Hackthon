import { env } from '../../config/env.js';

export const swiggyProvider = {
  id: 'swiggy',
  name: 'Swiggy Courier Integration',
  description: 'External commercial delivery integration (requires official API credentials).',

  async getQuoteOrStatus() {
    // External integration remains disabled unless official partner API credentials and agreements exist.
    return {
      id: this.id,
      name: this.name,
      enabled: Boolean(env.enableSwiggyDelivery),
      available: false,
      reason:
        'Unavailable: Official Swiggy commercial delivery API credentials and merchant permissions are not configured.',
      deliveryFee: null,
      currency: null,
      estimatedMinutes: null,
      estimatedDeliveryAt: null,
      disclaimer: 'No external courier quote or booking is active.',
    };
  },
};
