import axios from 'axios';

// const API_BASE = import.meta.env.VITE_API_URL || '/api';
const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');

const API_ORIGIN = new URL(API_BASE, window.location.origin).origin;

// Resolve food image URLs from the backend.
export function getAssetUrl(imageUrl) {
  if (!imageUrl) return '';

  // Preserve external image URLs, including Cloudinary.
  if (/^https?:\/\//i.test(imageUrl)) {
    try {
      const url = new URL(imageUrl);

      // Old uploaded-image URLs may incorrectly point to Vercel.
      if (
        url.pathname.startsWith('/uploads/') &&
        url.hostname === window.location.hostname
      ) {
        return `${API_ORIGIN}${url.pathname}${url.search}`;
      }

      return imageUrl;
    } catch {
      return imageUrl;
    }
  }

  // Resolve relative upload paths against the backend.
  return `${API_ORIGIN}/${imageUrl.replace(/^\/+/, '')}`;
}

const client = axios.create({
  baseURL: API_BASE,
  timeout: 10000,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

client.interceptors.request.use((config) => {
  const token = localStorage.getItem('secondserve_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

function extractErrorMessage(err) {
  if (err?.response?.data?.error) return err.response.data.error;
  if (err?.code === 'ECONNABORTED') return 'Request timed out. Please try again.';
  if (!err?.response) return 'Unable to reach the Feed One server. Please verify the backend is running.';
  return err?.message || 'Something went wrong. Please try again.';
}

export const api = {
  async health() {
    try {
      const { data } = await client.get('/health');
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async register(payload) {
    try {
      const { data } = await client.post('/auth/register', payload);
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async login(payload) {
    try {
      const { data } = await client.post('/auth/login', payload);
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async logout() {
    try {
      const { data } = await client.post('/auth/logout');
      return data;
    } catch {
      return { message: 'Signed out' };
    }
  },

  async me() {
    try {
      const { data } = await client.get('/auth/me');
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async updateProfile(payload) {
    try {
      const { data } = await client.patch('/users/me', payload);
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async getAIHealth() {
    try {
      const { data } = await client.get('/ai/health');
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async extractDonation(message, simulateFallback = false) {
    try {
      const { data } = await client.post('/ai/extract', {
        message,
        simulate_fallback: simulateFallback,
      });
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async getRescueIQ(params = {}) {
    try {
      const { data } = await client.get('/rescueiq', { params });
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async checkPickupWindow(listingId, origin = 'library') {
    try {
      const { data } = await client.post('/rescueiq/pickup-check', { listing_id: listingId, origin });
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async getListings(params = {}) {
    try {
      const { data } = await client.get('/listings', { params });
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async getMyListings() {
    try {
      const { data } = await client.get('/listings/mine');
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async createListing(payload) {
    try {
      const { data } = await client.post('/listings', payload);
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async updateListing(id, payload) {
    try {
      const { data } = await client.patch(`/listings/${id}`, payload);
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async cancelListing(id) {
    try {
      const { data } = await client.delete(`/listings/${id}`);
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async createClaim(payload) {
    try {
      const idempotencyKey =
        payload.idempotency_key ||
        (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);
      const { data } = await client.post(
        '/claims',
        { ...payload, idempotency_key: idempotencyKey },
        { headers: { 'Idempotency-Key': idempotencyKey } }
      );
      return data;
    } catch (err) {
      const error = new Error(extractErrorMessage(err));
      error.status = err?.response?.status;
      error.remaining_quantity = err?.response?.data?.remaining_quantity;
      error.listing = err?.response?.data?.listing;
      throw error;
    }
  },

  async getMyClaims() {
    try {
      const { data } = await client.get('/claims/mine');
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async verifyClaim(payload) {
    try {
      const { data } = await client.post('/claims/verify', payload);
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async cancelClaim(id) {
    try {
      const { data } = await client.post(`/claims/${id}/cancel`);
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async createBulkClaim(items) {
    try {
      const idempotencyKey =
        typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
      const { data } = await client.post(
        '/claims/bulk',
        { items, idempotency_key: idempotencyKey },
        { headers: { 'Idempotency-Key': idempotencyKey } }
      );
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  getImpactCsvUrl() {
    return `${API_BASE}/dashboard/export`;
  },

  async getDashboard() {
    try {
      const { data } = await client.get('/dashboard');
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async getDonorDashboard() {
    try {
      const { data } = await client.get('/dashboard/donor');
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async getNotifications() {
    try {
      const { data } = await client.get('/notifications');
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async markNotificationRead(id) {
    try {
      const { data } = await client.patch(`/notifications/${id}/read`);
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async uploadFoodPhotos(files, { captureSource = 'gallery', captureTimestamp = null, onProgress } = {}) {
    try {
      const formData = new FormData();
      files.forEach((file) => formData.append('photos', file));
      formData.append('capture_source', captureSource);
      if (captureTimestamp) formData.append('capture_timestamp', captureTimestamp);
      const { data } = await client.post('/uploads/food', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 30000,
        onUploadProgress(evt) {
          if (onProgress && evt.total) {
            onProgress(Math.round((evt.loaded * 100) / evt.total));
          }
        },
      });
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async deleteFoodPhoto(id) {
    try {
      const { data } = await client.delete(`/uploads/food/${encodeURIComponent(id)}`);
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async getClaimDonorContact(claimId) {
    try {
      const { data } = await client.get(`/claims/${claimId}/contact`);
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async requestClaimExtension(claimId, { requested_minutes, reason = '' }) {
    try {
      const { data } = await client.post(`/claims/${claimId}/extension`, { requested_minutes, reason });
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async getMyExtensions() {
    try {
      const { data } = await client.get('/extensions/mine');
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async approveExtension(id, note = '') {
    try {
      const { data } = await client.patch(`/extensions/${id}/approve`, { note });
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async rejectExtension(id, note = '') {
    try {
      const { data } = await client.patch(`/extensions/${id}/reject`, { note });
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async getDeliveryProviders(listingId, dropoffAddress = '') {
    try {
      const { data } = await client.get('/delivery/providers', {
        params: {
          ...(listingId ? { listing_id: listingId } : {}),
          ...(dropoffAddress ? { dropoff_address: dropoffAddress } : {}),
        },
      });
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async getAvailableDeliveries() {
    try {
      const { data } = await client.get('/deliveries/available');
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async getDelivery(id) {
    try {
      const { data } = await client.get(`/deliveries/${id}`);
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async acceptDelivery(id) {
    try {
      const { data } = await client.post(`/deliveries/${id}/accept`);
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async updateDeliveryStatus(id, status, note = '') {
    try {
      const { data } = await client.patch(`/deliveries/${id}/status`, { status, note });
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async verifyDeliveryPickup(id, pickup_code) {
    try {
      const { data } = await client.post(`/deliveries/${id}/pickup`, { pickup_code });
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async completeDelivery(id, delivery_code) {
    try {
      const { data } = await client.post(`/deliveries/${id}/complete`, { delivery_code });
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async updateDeliveryLocation(id, { lat, lng, accuracy = null }) {
    try {
      const { data } = await client.patch(`/deliveries/${id}/location`, { lat, lng, accuracy });
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async getOrders() {
    try {
      const { data } = await client.get('/orders');
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async getOrder(id) {
    try {
      const { data } = await client.get(`/orders/${id}`);
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async getOrderTracking(id) {
    try {
      const { data } = await client.get(`/orders/${id}/tracking`);
      return data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },
};
