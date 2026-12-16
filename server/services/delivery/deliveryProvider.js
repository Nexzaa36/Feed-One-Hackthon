import { campusDeliveryProvider } from './campusDeliveryProvider.js';
import { swiggyProvider } from './swiggyProvider.js';
import { zomatoProvider } from './zomatoProvider.js';

const PROVIDERS = {
  campus_delivery: campusDeliveryProvider,
  swiggy: swiggyProvider,
  zomato: zomatoProvider,
};

export function getDeliveryProviderAdapter(providerId = 'campus_delivery') {
  return PROVIDERS[providerId] || null;
}

export async function listDeliveryProviders(context = {}) {
  const results = await Promise.all(
    Object.values(PROVIDERS).map((provider) => provider.getQuoteOrStatus(context))
  );
  return results;
}
