import axios from 'axios';
import { jwtDecode } from 'jwt-decode';

const axiosInstance = axios.create({
  baseURL: '/',
});

axiosInstance.interceptors.request.use(
  async (config) => {
    const token = localStorage.getItem('authTokens');
    if (token) {
      const authToken: string = JSON.parse(token);
      const decodedToken = jwtDecode<{ exp: number }>(authToken);
      if (decodedToken.exp * 1000 < Date.now()) {
        localStorage.removeItem('authTokens');
        localStorage.setItem('sessionExpired', 'true');
        window.location.replace('/login');
        return Promise.reject(new Error('Session expired'));
      }
      config.headers['Authorization'] = `Bearer ${authToken}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  },
);

axiosInstance.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('authTokens');
      localStorage.setItem('sessionExpired', 'true');
      window.location.replace('/login');
    }
    return Promise.reject(error);
  },
);

export default axiosInstance;
