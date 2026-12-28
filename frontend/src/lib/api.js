import axios from 'axios';
import { seguirPeticion, terminarPeticion } from '@/lib/progreso';

const BASE = process.env.REACT_APP_BACKEND_URL;
export const API = `${BASE}/api`;

const api = axios.create({ baseURL: API });

// Cuántas consultas (GET) van en camino: EsperaCarga muestra el esqueleto de
// una pantalla hasta que terminan, para que no se llene a pedazos.
let enCurso = 0;
const oyentes = new Set();
const avisar = () => oyentes.forEach((fn) => fn(enCurso));
export const peticionesEnCurso = () => enCurso;
export function alCambiarPeticiones(fn) { oyentes.add(fn); return () => oyentes.delete(fn); }
const terminar = (config) => { if (config && config._contada) { config._contada = false; enCurso = Math.max(0, enCurso - 1); avisar(); } };

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('herco_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  if ((config.method || 'get') === 'get') { config._contada = true; enCurso += 1; avisar(); }
  seguirPeticion(config); // barra con el porcentaje de lo que sube o baja
  return config;
});

api.interceptors.response.use(
  (res) => { terminar(res.config); terminarPeticion(res.config); return res; },
  (err) => {
    terminar(err.config);
    terminarPeticion(err.config);
    if (err.response && err.response.status === 401) {
      localStorage.removeItem('herco_token');
      if (!window.location.pathname.startsWith('/login') && !window.location.pathname.startsWith('/register')) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(err);
  }
);

export default api;
