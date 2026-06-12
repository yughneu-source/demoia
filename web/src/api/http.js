import axios from 'axios';
import { message } from 'antd';

const http = axios.create({ baseURL: '/api', timeout: 20000 });

http.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

http.interceptors.response.use(
  (res) => res.data,
  (err) => {
    const msg = err.response?.data?.message || err.message || '请求失败';
    if (err.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      if (location.pathname !== '/login') location.href = '/login';
    } else {
      message.error(msg);
    }
    return Promise.reject(err);
  }
);

export default http;
