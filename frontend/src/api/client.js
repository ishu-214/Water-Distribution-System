import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('wl_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    const method = (response.config?.method || '').toLowerCase();
    const url = response.config?.url || '';
    if (['post', 'put', 'patch', 'delete'].includes(method) && !url.startsWith('/auth/')) {
      window.dispatchEvent(new CustomEvent('leakvision:data-changed', { detail: { method, url } }));
    }
    return response;
  },
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('wl_token');
      localStorage.removeItem('wl_user');
    }
    return Promise.reject(error);
  }
);

export default api;
