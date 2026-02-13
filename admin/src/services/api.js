import axios from 'axios';
import { useAuthStore } from '../store/authStore';

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor
api.interceptors.request.use(
  (config) => {
    const { accessToken } = useAuthStore.getState();
    if (accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        const { refreshToken } = useAuthStore.getState();
        const response = await axios.post('/api/auth/refresh', {
          refreshToken,
        });

        const { accessToken: newAccessToken } = response.data.data;
        useAuthStore.getState().updateToken(newAccessToken);

        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return api(originalRequest);
      } catch (err) {
        useAuthStore.getState().logout();
        window.location.href = '/login';
        return Promise.reject(err);
      }
    }

    return Promise.reject(error);
  }
);

// Auth APIs
export const authAPI = {
  login: (email, password) =>
    api.post('/auth/login', { email, password }),

  logout: () => api.post('/auth/logout'),

  getMe: () => api.get('/auth/me'),
};

// User APIs
export const userAPI = {
  getUsers: (params) => api.get('/admin/users', { params }),

  getUserById: (id) => api.get(`/admin/users/${id}`),

  updateUser: (id, data) => api.put(`/admin/users/${id}`, data),

  deleteUser: (id) => api.delete(`/admin/users/${id}`),
};

// Consent APIs
export const consentAPI = {
  getConsents: () => api.get('/consents'),

  getConsentById: (id) => api.get(`/consents/${id}`),

  createConsent: (data) => api.post('/consents', data),

  updateConsent: (id, data) => api.put(`/consents/${id}`, data),

  deleteConsent: (id) => api.delete(`/consents/${id}`),
};

// Push APIs
export const pushAPI = {
  sendToAll: (data) => api.post('/admin/push/send-all', data),

  sendToUsers: (data) => api.post('/admin/push/send', data),

  getHistory: (params) => api.get('/admin/push/history', { params }),
};

// Stats APIs
export const statsAPI = {
  getDashboard: () => api.get('/admin/stats/dashboard'),
  getSubscriptionStats: () => api.get('/admin/stats/subscriptions'),
  getTradeDataStats: () => api.get('/admin/stats/trade-data'),
  getPopularSearches: (params) => api.get('/search/popular', { params }),
};

// Watchlist APIs
export const watchlistAPI = {
  getAll: (params) => api.get('/admin/watchlists', { params }),
};

// Subscription APIs (admin)
export const subscriptionAPI = {
  updateTier: (userId, data) => api.put(`/admin/users/${userId}/tier`, data),
};

// Data Management APIs (admin)
export const dataAPI = {
  collectTrades: () => api.post('/admin/data/collect'),
  getTradeStats: () => api.get('/admin/data/stats'),
};

// Payment APIs (admin)
export const paymentAPI = {
  getPayments: (params) => api.get('/admin/payments', { params }),
};

export default api;
