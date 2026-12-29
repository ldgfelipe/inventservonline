'use client';

import { useState } from 'react';

/* Bloque de anuncios A-ADS (unidad 2467649), visible en todo el sitio,
   tambien para usuarios logueados. Barra fija inferior con boton de
   cierre por sesion de pagina; el padding inferior del body evita que
   tape el contenido al hacer scroll. */
export default function AnuncioAads() {
  const [cerrado, setCerrado] = useState(false);
  if (cerrado) return null;

  return (
    <>
      <style>{'body { padding-bottom: 132px; }'}</style>
      <div
        id="frame"
        style={{
          width: '100%',
          margin: 'auto',
          position: 'fixed',
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 99998,
          background: '#ffffff',
          borderTop: '1px solid #e5e7eb',
          padding: '4px 0',
        }}
      >
        <button
          type="button"
          aria-label="Cerrar anuncio"
          onClick={() => setCerrado(true)}
          style={{
            position: 'absolute',
            top: 2,
            right: 6,
            border: 'none',
            background: 'transparent',
            color: '#6b7280',
            fontSize: 16,
            lineHeight: 1,
            cursor: 'pointer',
            padding: 4,
          }}
        >
          ×
        </button>
        <iframe
          data-aa="2467649"
          src="//acceptable.a-ads.com/2467649/?size=Adaptive"
          title="Anuncio"
          style={{
            border: 0,
            padding: 0,
            width: '70%',
            height: 120,
            overflow: 'hidden',
            display: 'block',
            margin: 'auto',
          }}
        />
      </div>
    </>
  );
}
