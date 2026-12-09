import axios from 'axios';

const API_BASE = (typeof window !== 'undefined' && window.location.hostname !== 'localhost' ? 'https://testpilot-api-kci4.onrender.com/api' : 'http://localhost:5000/api');

const api = axios.create({
  baseURL: API_BASE,
  timeout: 110000
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('testpilot_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function getArtifactUrl(runId, type) {
  const token = localStorage.getItem('testpilot_token') || '';
  return `${API_BASE}/runs/${runId}/artifacts/${type}?token=${encodeURIComponent(token)}`;
}

export function getVisualImageUrl(projectId, kind, filename) {
  if (!filename) return null;
  const token = localStorage.getItem('testpilot_token') || '';
  return `${API_BASE}/visual/projects/${projectId}/image/${kind}/${encodeURIComponent(filename)}?token=${encodeURIComponent(token)}`;
}

export default api;

