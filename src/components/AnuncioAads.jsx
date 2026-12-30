'use client';

import { usePathname } from 'next/navigation';

/* Bloque de anuncios A-ADS (unidad 2467649).
   Va al final de la pagina, arriba del pie de pagina, en el flujo del
   contenido: nunca flotante ni sobre la pantalla.
   - En las pantallas de la aplicacion (panel, admin, etiquetas, scan)
     no se muestra: ahi el sistema ocupa toda la pantalla y el anuncio
     quedaba encima de todo estorbando.
   - En las paginas que ya traen pie de pagina, el bloque lo pinta el
     Footer justo arriba de el; el componente del layout se oculta en
     esas rutas para no duplicarlo. */

const RUTAS_APP = ['/panel', '/admin', '/etiquetas', '/scan'];
const RUTAS_CON_FOOTER = ['/precios', '/ayuda', '/mapa-del-sitio'];

function esRutaApp(pathname) {
  return RUTAS_APP.some((r) => pathname === r || pathname.startsWith(r + '/'));
}

export function BloqueAnuncio() {
  const pathname = usePathname() || '/';
  if (esRutaApp(pathname)) return null;

  return (
    <div
      id="frame"
      style={{
        width: '100%',
        margin: 'auto',
        position: 'relative',
        background: '#ffffff',
        borderTop: '1px solid #e5e7eb',
        padding: '8px 0',
      }}
    >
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
  );
}

export default function AnuncioAads() {
  const pathname = usePathname() || '/';
  if (pathname === '/') return null;
  if (RUTAS_CON_FOOTER.some((r) => pathname === r || pathname.startsWith(r + '/'))) return null;
  return <BloqueAnuncio />;
}
