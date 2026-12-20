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

const fetchData = {
  get: async (url: string, params = {}) => {
    return axiosInstance.get(url, { params });
  },

  post: async (url: string, data = {}) => {
    return axiosInstance.post(url, data);
  },
};

export default fetchData;
