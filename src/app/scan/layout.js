import RegistrarSW from '@/components/escaner/RegistrarSW';

/* PWA del escaner movil: instalable desde el navegador, abre en
   /scan en pantalla completa y conserva la sesion existente. */
export const metadata = {
  title: 'Inventser Escáner',
  description: 'Escáner móvil de inventario y venta rápida de Inventser.',
  manifest: '/manifest.webmanifest',
  themeColor: '#2563eb',
  appleWebApp: {
    capable: true,
    title: 'Inventser Escáner',
    statusBarStyle: 'default',
  },
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export default function ScanLayout({ children }) {
  return (
    <>
      <RegistrarSW />
      {children}
    </>
  );
}
