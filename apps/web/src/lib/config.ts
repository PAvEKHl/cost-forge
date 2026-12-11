// Адрес API: из NEXT_PUBLIC_API_URL (задаётся в Vercel). localhost — только фолбэк для локальной разработки.
const DEV_API_URL = 'http://localhost:4000';
export const API = (process.env.NEXT_PUBLIC_API_URL || (process.env.NODE_ENV === 'development' ? DEV_API_URL : '')).replace(/\/+$/, '');
