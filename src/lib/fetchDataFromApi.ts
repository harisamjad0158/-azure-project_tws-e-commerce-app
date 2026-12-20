import axios from 'axios';

const baseURL =
  typeof window !== 'undefined'
    ? `${window.location.origin}/api`
    : (
        process.env.INTERNAL_API_URL ||
        process.env.NEXT_PUBLIC_API_URL ||
        'http://localhost:3000/api'
      );

export const axiosInstance = axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
  timeout: 15000,
});

function getBrowserToken(): string | null {
  if (typeof document === 'undefined') {
    return null;
  }

  const cookie = document.cookie
    .split(';')
    .map(value => value.trim())
    .find(value => value.startsWith('token='));

  if (!cookie) {
    return null;
  }

  try {
    return decodeURIComponent(
      cookie.slice('token='.length),
    ) || null;
  } catch {
    return null;
  }
}

axiosInstance.interceptors.request.use(config => {
  const token = getBrowserToken();

  if (token && !config.headers.has('Authorization')) {
    config.headers.set(
      'Authorization',
      `Bearer ${token}`,
    );
  }

  return config;
});

const fetchData = {
  get: async (url: string, params = {}) => {
    return axiosInstance.get(url, { params });
  },

  post: async (url: string, data = {}) => {
    return axiosInstance.post(url, data);
  },
};

export default fetchData;
