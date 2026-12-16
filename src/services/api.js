import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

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
};
