'use client';

import { useEffect } from 'react';
import { installGlobalErrorLogging } from '@/lib/errorLog';

export function GlobalErrorHooks() {
  useEffect(() => {
    installGlobalErrorLogging();
  }, []);
  return null;
}
