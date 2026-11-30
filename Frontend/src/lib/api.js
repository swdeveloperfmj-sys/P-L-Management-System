import axios from 'axios';

export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api', timeout: 30000 });
api.interceptors.response.use((r) => r, (error) => {
  const message = error.response?.data?.message || (error.code === 'ERR_NETWORK' ? 'Could not connect to the API. Check that the backend and MongoDB are running.' : error.message);
  return Promise.reject(Object.assign(error, { userMessage: message }));
});
export const payload = (response) => response.data.data;
export async function downloadFile(url, filename, params) {
  const response = await api.get(url, { params, responseType: 'blob' });
  const href = URL.createObjectURL(response.data);
  const link = document.createElement('a'); link.href = href; link.download = filename; link.click(); URL.revokeObjectURL(href);
}
