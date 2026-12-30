'use client';

import { useEffect } from 'react';

/* Registra el service worker solo para el alcance /scan, para que
   la PWA del escaner no interfiera con el resto del sitio. */
export default function RegistrarSW() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker
      .register('/sw.js', { scope: '/scan' })
      .catch(() => { /* sin SW la app sigue funcionando en el navegador */ });
  }, []);
  return null;
}
