'use client';

import { useEffect } from 'react';
import { api, getClientId } from '@/lib/api';

/** Регистрирует посетителя (по client-id) при открытии сайта — для CRM админа. */
export function VisitorBootstrap() {
  useEffect(() => {
    api.post('/visitors', { clientId: getClientId() }).catch(() => undefined);
  }, []);
  return null;
}
